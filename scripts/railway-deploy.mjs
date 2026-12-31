import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

export const order = ["migrate", "bot", "web"];
const sha = process.env.GITHUB_SHA;
const registry = "ghcr.io/oasis-of-reason/oasis-";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trimEnd();

export function affects(target, path) {
  if (path.startsWith("packages/database/prisma/migrations/") || path === "scripts/migrate.mjs")
    return target === "migrate";
  if (path === "packages/database/prisma/schema.prisma") return true;
  if (target === "migrate") return false;
  return path.startsWith("apps/" + target + "/") ||
    path.startsWith("packages/shared/") || path.startsWith("packages/database/") ||
    (target === "bot" && ["scripts/bot-entrypoint.mjs", "apps/web/public/images/logo.png"].includes(path)) ||
    ["package.json", "package-lock.json", ".npmrc", ".dockerignore", "deploy/Dockerfile"].includes(path);
}

export function revision(target, image) {
  const prefix = registry + target + ":";
  if (!image?.startsWith(prefix)) throw Error("Unknown production image for " + target);
  const tag = image.slice(prefix.length);
  if (/^sha-[0-9a-f]{40}$/.test(tag)) return tag.slice(4);
  if (/^v\d+(\.\d+)+$/.test(tag)) return "refs/tags/" + tag;
  throw Error("Cannot compare an unversioned image for " + target);
}

export function changedTargets(images, head, changed = (base, tip) =>
  git("diff", "--no-renames", "--name-only", "-z", base, tip, "--").split("\0")) {
  return order.filter(target => changed(revision(target, images[target]), head)
    .some(path => affects(target, path)));
}

async function api(query, variables = {}) {
  const res = await fetch("https://backboard.railway.com/graphql/v2", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json", "Project-Access-Token": process.env.RAILWAY_TOKEN.trim() },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw Error("Railway HTTP " + res.status);
  const { data, errors } = await res.json();
  if (errors?.length) throw Error("Railway: " + errors[0].message);
  return data;
}

async function production() {
  const { projectToken: { environmentId } } = await api("query { projectToken { environmentId } }");
  const { environment } = await api(`query($id:String!){environment(id:$id){
    name serviceInstances{edges{node{serviceId serviceName source{image}
      latestDeployment{id status deploymentStopped meta}
      activeDeployments{id status deploymentStopped meta}
    }}}
  }}`, { id: environmentId });
  if (environment.name !== "production") throw Error("Expected the production environment");
  const services = {}, images = {};
  for (const target of order) {
    const service = environment.serviceInstances.edges.find(e => e.node.serviceName === target)?.node;
    if (!service?.latestDeployment) throw Error("Missing service: " + target);
    const latest = service.latestDeployment;
    if (["BUILDING","DEPLOYING","INITIALIZING","QUEUED","WAITING","NEEDS_APPROVAL"].includes(latest.status))
      throw Error(target + " already deploying. Retry after it finishes.");
    const active = service.activeDeployments.find(d => d.status === "SUCCESS" && !d.deploymentStopped);
    const baseline = target === "migrate" ? latest : active;
    if (!baseline || baseline.status !== "SUCCESS" || (target === "migrate" && !baseline.deploymentStopped))
      throw Error("No safe baseline for " + target + ". Check Railway before retrying.");
    services[target] = service;
    images[target] = baseline.meta.image;
  }
  return { environmentId, services, images };
}

export function ready(target, deployment, image, logs = []) {
  if (["CRASHED","FAILED","REMOVED","REMOVING","SKIPPED","NEEDS_APPROVAL"].includes(deployment.status))
    throw Error(target + " deployment " + deployment.status);
  if (deployment.status !== "SUCCESS") return false;
  if (deployment.meta.image !== image) throw Error("Unexpected deployed image for " + target);
  if (target === "migrate") return deployment.deploymentStopped &&
    logs.some(line => line.message.includes("Migrations and website table grants completed."));
  if (deployment.deploymentStopped) throw Error(target + " stopped unexpectedly");
  return target === "web" || logs.some(line => line.message.includes("Reminder worker started."));
}

async function deploy(target, service, environmentId) {
  const image = registry + target + ":sha-" + sha;
  const serviceId = service.serviceId;
  console.log("Deploying " + image);
  if (service.source.image === image && target === "migrate") {
    await api(`mutation($serviceId:String!,$environmentId:String!){
      serviceInstanceDeployV2(serviceId:$serviceId,environmentId:$environmentId)
    }`, { serviceId, environmentId });
  } else {
    const patch = { source: { image } };
    if (target !== "migrate") {
      patch.variables = { OASIS_DEPLOYMENT: { value: sha + "@" + new Date().toISOString() } };
    }
    await api(`mutation($environmentId:String!,$patch:EnvironmentConfig!){
      environmentPatchCommit(environmentId:$environmentId,patch:$patch,skipDeploys:false)
    }`, { environmentId, patch: { services: { [serviceId]: patch } } });
  }
  for (let n = 0; n < 100; n++) {
    await wait(6000);
    const { serviceInstance: { latestDeployment: d } } = await api(`query($serviceId:String!,$environmentId:String!){
      serviceInstance(serviceId:$serviceId,environmentId:$environmentId){
        latestDeployment{id status deploymentStopped meta}
      }
    }`, { serviceId, environmentId });
    if (!d || d.id === service.latestDeployment.id) continue;
    const logs = target !== "web" && d.status === "SUCCESS"
      ? (await api("query($id:String!){deploymentLogs(deploymentId:$id,limit:500){message}}", { id: d.id })).deploymentLogs : [];
    if (ready(target, d, image, logs)) {
      console.log(target + " verified: " + d.id);
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, "- Deployed `" + image + "`\n");
      return;
    }
  }
  throw Error("Timed out waiting for " + target + " readiness");
}

async function main() {
  if (!process.env.RAILWAY_TOKEN?.trim() || !/^[0-9a-f]{40}$/.test(sha) || git("rev-parse","HEAD") !== sha)
    throw Error("Missing Railway token or unexpected checkout");
  const planning = process.argv[2] === "plan";
  if (!planning && process.argv[2] !== "deploy") throw Error("Expected plan or deploy");
  const [tip] = git("ls-remote", "origin", "refs/heads/main").split(/\s/);
  if (tip !== sha) {
    console.log("Superseded by newer main commit. Skipping.");
    return;
  }
  const { environmentId, services, images } = await production();
  const targets = changedTargets(images, sha);
  console.log("Changed services:", targets.join(", ") || "none");
  if (planning) {
    appendFileSync(process.env.GITHUB_OUTPUT, "targets=" + targets.join(" ") + "\n");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, "Selected services: " + (targets.join(", ") || "none") + "\n\n");
    return;
  }
  if (targets.join(" ") !== process.env.TARGETS) throw Error("Deployment plan changed. Retry verification.");
  for (const target of targets) await deploy(target, services[target], environmentId);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
