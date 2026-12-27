import assert from "node:assert/strict";
import { test } from "node:test";
import { changedTargets, ready, revision } from "../scripts/railway-deploy.mjs";

const prefix = "ghcr.io/oasis-of-reason/oasis-";
const images = {
  web: prefix + "web:v1.0.0.2",
  bot: prefix + "bot:v1.0.0.1",
  migrate: prefix + "migrate:sha-" + "b".repeat(40),
};
const plan = (...files: string[]) => changedTargets(images, "HEAD", () => files);

test("website and bot deploy independently, docs and tests don't restart production", () => {
  assert.deepEqual(plan("apps/web/src/app/globals.css", "apps/web/src/components/cookies-view.tsx"), ["web"]);
  assert.deepEqual(plan("apps/bot/src/index.ts", "scripts/bot-entrypoint.mjs"), ["bot"]);
  assert.deepEqual(plan("docs/DEPLOYMENT.md", "tests/example.ts", ".github/workflows/verify.yml"), []);
  assert.deepEqual(plan("packages/shared/src/index.ts"), ["bot", "web"]);
  assert.deepEqual(plan("packages/database/src/index.ts"), ["bot", "web"]);
  assert.deepEqual(plan("package-lock.json", "deploy/Dockerfile"), ["bot", "web"]);
});

test("database jobs precede apps and only run on migration inputs", () => {
  const sql = "packages/database/prisma/migrations/20261227_test/migration.sql";
  assert.deepEqual(plan(sql), ["migrate"]);
  assert.deepEqual(plan(sql, "apps/web/package.json"), ["migrate", "web"]);
  assert.deepEqual(plan("scripts/migrate.mjs"), ["migrate"]);
  assert.deepEqual(plan("packages/database/prisma/schema.prisma"), ["migrate", "bot", "web"]);
});

test("compare independently against release and commit tags, including previously missed changes", () => {
  assert.equal(revision("migrate", images.migrate), "b".repeat(40));
  assert.deepEqual(changedTargets(images, "HEAD", (base: string) =>
    base === "refs/tags/v1.0.0.1" ? ["apps/bot/src/config.ts"] : ["docs/DEPLOYMENT.md"]), ["bot"]);
  assert.throws(() => revision("bot", images.web));
  assert.throws(() => revision("bot", prefix + "bot:latest"));
});

test("wait for completed migrations, a ready bot and a healthy matching web deployment", () => {
  const running = { status: "SUCCESS", deploymentStopped: false, meta: { image: "expected" } };
  const stopped = { ...running, deploymentStopped: true };
  const done = [{ message: "Migrations and website table grants completed." }];
  assert.equal(ready("migrate", running, "expected", done), false);
  assert.equal(ready("migrate", stopped, "expected", []), false);
  assert.equal(ready("migrate", stopped, "expected", done), true);
  assert.equal(ready("bot", running, "expected", []), false);
  assert.equal(ready("bot", running, "expected", [{ message: "Reminder worker started." }]), true);
  assert.equal(ready("web", running, "expected"), true);
  assert.throws(() => ready("web", stopped, "expected"));
  assert.throws(() => ready("web", running, "other"));
  assert.throws(() => ready("migrate", { ...stopped, status: "CRASHED" }, "expected", done));
});
