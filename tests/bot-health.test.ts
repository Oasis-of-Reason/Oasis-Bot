import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { Client } from "discord.js";
import axios from "axios";
import { prisma } from "@oasis/database";
import { serviceInfo } from "@oasis/shared";

test("deployment time belongs to the running revision", t => {
  const env = process.env;
  t.after(() => { process.env = env; });
  const sha = "abc1".repeat(10);
  const when = "2026-12-29T14:22:51.000Z";
  process.env = { ...env, OASIS_VERSION: sha, OASIS_DEPLOYMENT: sha + "@" + when };
  assert.equal(serviceInfo().deployedAt, when);
  assert.equal(serviceInfo().version, sha.slice(0, 8));
  process.env.OASIS_VERSION = "v1.0.0.2";
  assert.equal(serviceInfo().deployedAt, null);
  assert.equal(serviceInfo().version, "v1.0.0.2");
});

test("team health checks, two-step login and protection against replacing a live session", async t => {
  const env = process.env;
  const adapter = axios.defaults.adapter;
  const original = { findUnique: prisma.guildConfig.findUnique, upsert: prisma.guildConfig.upsert };
  t.after(() => {
    process.env = env;
    axios.defaults.adapter = adapter;
    Object.assign(prisma.guildConfig, original);
  });
  process.env = { ...env, DRAFT_KEY: "ab".repeat(32), OASIS_GUILD_ID: "guild", ROLE_ADMIN_ID: "admin",
    ROLE_MODERATOR_ID: "moderator", ROLE_COMMUNITY_GUIDE_ID: "guide", ROLE_EVENT_HOST_ID: "host",
    VRC_USERNAME: "mock+user@example.com", VRC_PASSWORD: "a:b /%+雪" };
  delete process.env.DRAFT_KEY_FILE;
  let cookie = "";
  let signedIn = false;
  let logins = 0;
  let method = "emailOtp";
  axios.defaults.adapter = async config => {
    const reply = (data: object, token: string) => ({
      data, config, status: 200, statusText: "OK", headers: { "set-cookie": [token + "; Secure"] },
    });
    if (config.auth) {
      assert.deepEqual(config.auth, logins === 0
        ? { username: "mock%2Buser%40example.com", password: "a%3Ab%20%2F%25%2B%E9%9B%AA" }
        : { username: "mock", password: "mock" });
      logins++;
      return reply({ requiresTwoFactorAuth: [method] }, "auth=mock==");
    }
    if (config.method === "post") {
      assert.equal(config.url, "/auth/twofactorauth/" + method.toLowerCase() + "/verify");
      assert.equal(config.headers.Cookie, "auth=mock==");
      signedIn = true;
      return reply({ verified: true }, "twoFactorAuth=mock");
    }
    assert.ok(signedIn);
    const result = reply({ id: "usr_test" }, "auth=verified==");
    result.headers["set-cookie"].push("transient=" + "x".repeat(500));
    return result;
  };
  Object.assign(prisma.guildConfig, {
    findUnique: async () => ({ vrcLoginToken: cookie }),
    upsert: async ({ update }: { update: { vrcLoginToken: string } }) => { cookie = update.vrcLoginToken; },
  });
  const { startDraftServer } = await import("../apps/bot/src/draftServer");
  const roles = new Set(["host"]);
  const client = { isReady: () => true, guilds: { fetch: async () => ({
    members: { fetch: async () => ({ roles: { cache: roles } }) },
  }) } } as unknown as Client;
  const server = startDraftServer(client, 0, "127.0.0.1")!;
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const call = (path: string, code = "", user = "1".repeat(18)) => fetch("http://127.0.0.1:" + address.port + "/admin/" + path, {
    method: "POST", headers: { authorization: "Bearer " + process.env.DRAFT_KEY, "x-host-id": user, "x-request-id": "a".repeat(36) }, body: code,
  });
  assert.equal((await call("health")).status, 403);
  assert.equal((await call("vrchat")).status, 403);
  for (const role of ["moderator", "guide"]) {
    roles.add(role);
    assert.equal((await call("health")).status, 200);
    assert.equal((await call("vrchat")).status, 403);
    roles.delete(role);
  }
  assert.equal(logins, 0);
  roles.add("admin");
  assert.equal((await (await call("health")).json()).vrchat, "disconnected");
  assert.deepEqual(await (await call("vrchat")).json(), { method: "emailotp" });
  assert.equal((await call("vrchat", "123456", "2".repeat(18))).status, 409);
  assert.equal((await call("vrchat", "short")).status, 400);
  assert.deepEqual(await (await call("vrchat", "123456")).json(), { connected: true });
  assert.equal(cookie, "auth=verified==; twoFactorAuth=mock");
  const health = await (await call("health")).json();
  assert.equal(health.online, true);
  assert.equal(health.vrchat, "connected");
  assert.ok(!JSON.stringify(health).includes("auth="));
  assert.deepEqual(await (await call("vrchat")).json(), { connected: true });
  assert.equal(logins, 1);
  method = "totp";
  const { loginToVRChat } = await import("../apps/bot/src/helpers/vrcHelpers");
  assert.ok((await loginToVRChat("mock", "mock", "123456")).cookie.includes("auth=verified"));
});
