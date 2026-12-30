import assert from "node:assert/strict";
import { test } from "node:test";
import axios, { AxiosError } from "axios";
import { prisma } from "@oasis/database";

test("Bot Health identifies the failed VRChat step without exposing request or response data", async t => {
  const env = process.env;
  const adapter = axios.defaults.adapter;
  t.after(() => {
    process.env = env;
    axios.defaults.adapter = adapter;
  });
  process.env = { ...env, VRC_USERNAME: "private-user", VRC_PASSWORD: "private-password" };
  const secret = "private-user private-password private-cookie 654321 private-body";
  const warnings = t.mock.method(console, "warn", () => {});
  let stored = false;
  const original = { findUnique: prisma.guildConfig.findUnique, upsert: prisma.guildConfig.upsert };
  t.after(() => { Object.assign(prisma.guildConfig, original); });
  Object.assign(prisma.guildConfig, {
    findUnique: async () => stored ? { vrcLoginToken: secret } : null,
    upsert: async () => { throw Object.assign(Error(secret), { code: "P2000", meta: { secret } }); },
  });
  let status = 200;
  let headers: Record<string, string | string[]> = {};
  let networkError = "";
  let data: object = { error: secret };
  axios.defaults.adapter = async config => {
    if (networkError) throw new AxiosError(secret, networkError, config);
    return { config, status, headers, data, statusText: secret };
  };
  const { vrchatAdmin } = await import("../apps/bot/src/helpers/botHealth");
  const create = () => vrchatAdmin("guild");
  async function fail(expected: RegExp, client = create(), code = "") {
    const count = warnings.mock.callCount();
    await assert.rejects(client.login("admin", code), (error: Error) => {
      assert.match(error.message, expected);
      assert.doesNotMatch(error.message, /private-|654321/);
      assert.deepEqual(warnings.mock.calls[count].arguments, ["[Bot Health] " + error.message]);
      return true;
    });
    assert.equal(warnings.mock.callCount(), count + 1);
  }
  stored = true;
  status = 503;
  await fail(/session check failed .*HTTP 503/);
  stored = false;
  status = 401;
  await fail(/sign-in failed .*HTTP 401/);
  status = 429;
  await fail(/HTTP 429.*Rate limited/);
  status = 403;
  headers = { "cf-mitigated": "challenge" };
  await fail(/HTTP 403.*browser challenge/);
  networkError = "ETIMEDOUT";
  await fail(/sign-in failed.*ETIMEDOUT/);
  networkError = secret;
  await fail(/Request could not be completed/);
  networkError = "";
  status = 200;
  headers = { "content-type": "text/html" };
  await fail(/HTTP 200.*HTML/);
  headers = {};
  await fail(/Missing session cookie/);
  headers = { "set-cookie": ["auth=private-cookie"] };
  data = { requiresTwoFactorAuth: [secret] };
  await fail(/Unsupported verification method/);
  data = { requiresTwoFactorAuth: ["emailOtp"] };
  const client = create();
  assert.deepEqual(await client.login("admin", ""), { method: "emailotp" });
  status = 400;
  await fail(/code verification failed .*HTTP 400/, client, "654321");
  status = 200;
  data = { verified: true, body: secret };
  await fail(/session confirmation failed/, client, "654321");
  data = { verified: true, id: secret };
  await fail(/session save failed .*P2000.*column limit/, client, "654321");
  await assert.rejects(client.login("admin", "654321"), /Start a new login/);
  headers = { "set-cookie": ["transient=private-cookie"] };
  await fail(/Missing authentication cookie/);
});
