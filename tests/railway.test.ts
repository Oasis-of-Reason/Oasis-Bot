import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import type { Client } from "discord.js";
import { startDraftServer } from "../apps/bot/src/draftServer";
import { getBotConfig } from "../apps/web/src/lib/config";
import { calendarCredentials } from "../apps/bot/src/helpers/googleCalendarService";

test("Railway and Compose use the same private API with file secrets taking priority", () => {
  const previous = { ...process.env };
  const dir = mkdtempSync(join(tmpdir(), "oasis-config-"));
  const file = join(dir, "key");
  try {
    writeFileSync(file, "a".repeat(64) + "\n");
    delete process.env.BOT_INTERNAL_URL;
    delete process.env.BOT_INTERNAL_URL_FILE;
    process.env.DRAFT_KEY_FILE = file;
    process.env.DRAFT_KEY = "b".repeat(64);
    assert.deepEqual(getBotConfig(), { origin: "http://bot:3210", secret: "a".repeat(64) });
    delete process.env.DRAFT_KEY_FILE;
    process.env.BOT_INTERNAL_URL = "http://bot.railway.internal:3210/";
    assert.deepEqual(getBotConfig(), { origin: "http://bot.railway.internal:3210", secret: "b".repeat(64) });
    for (const value of ["http://user@host", "https://host/path", "file:///tmp", "http://host?x"]) {
      process.env.BOT_INTERNAL_URL = value;
      assert.throws(getBotConfig, /BOT_INTERNAL_URL/);
    }
    delete process.env.BOT_INTERNAL_URL;
    process.env.DRAFT_KEY = "too short";
    assert.throws(getBotConfig, /Invalid draft service key/);
  } finally {
    process.env = previous;
    unlinkSync(file);
    rmdirSync(dir);
  }
});

test("the bot authenticates the website's inline key before looking up a Discord member", async () => {
  const previous = { ...process.env };
  let lookups = 0;
  const client = { guilds: { fetch: async () => {
    lookups++;
    return { members: { fetch: async () => null } };
  } } } as unknown as Client;
  let server: ReturnType<typeof startDraftServer>;
  try {
    delete process.env.DRAFT_KEY_FILE;
    delete process.env.DRAFT_KEY;
    assert.equal(startDraftServer(client, 0, "127.0.0.1"), undefined);
    process.env.DRAFT_KEY = "invalid";
    assert.throws(() => startDraftServer(client, 0, "127.0.0.1"), /Invalid draft service key/);
    process.env.DRAFT_KEY = "cd".repeat(32);
    process.env.OASIS_GUILD_ID = "200000000000000000";
    server = startDraftServer(client, 0, "127.0.0.1")!;
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    delete process.env.BOT_INTERNAL_URL_FILE;
    process.env.BOT_INTERNAL_URL = "http://127.0.0.1:" + address.port;
    const { origin, secret } = getBotConfig();
    const send = async (key: string) => {
      const response = await fetch(origin + "/cookies/leaderboard", {
        method: "POST", headers: { authorization: "Bearer " + key,
          "x-host-id": "300000000000000000", "x-request-id": "a".repeat(36) },
      });
      assert.equal(response.status, 403);
      return response.json();
    };
    assert.deepEqual(await send("wrong"), {});
    assert.equal(lookups, 0);
    assert.deepEqual(await send(secret), { error: "Discord server membership required." });
    assert.equal(lookups, 1);
  } finally {
    server?.close();
    process.env = previous;
  }
});

test("Calendar accepts service account JSON in memory and preserves Docker file credentials", () => {
  const previous = { ...process.env };
  try {
    process.env.GOOGLE_APPLICATION_CREDENTIALS = "/run/secrets/google_calendar_credentials";
    process.env.GOOGLE_CREDENTIALS_JSON = "broken secret";
    assert.equal(calendarCredentials(), undefined);
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    assert.throws(calendarCredentials, { message: "GOOGLE_CREDENTIALS_JSON must contain a Google service account JSON object" });
    const credentials = { type: "service_account", client_email: "fixture@example.com", private_key: "-----BEGIN PRIVATE KEY-----\nfixture" };
    process.env.GOOGLE_CREDENTIALS_JSON = JSON.stringify(credentials);
    assert.deepEqual(calendarCredentials(), credentials);
    process.env.GOOGLE_CREDENTIALS_JSON = JSON.stringify({ ...credentials, type: "external_account" });
    assert.throws(calendarCredentials, /service account/);
  } finally {
    process.env = previous;
  }
});
