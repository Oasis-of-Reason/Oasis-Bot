import assert from "node:assert/strict";
import { test } from "node:test";
import { discordAppUrl } from "../apps/web/src/components/discord-link";

test("Discord threads, messages and invites open in the app", () => {
  assert.equal(discordAppUrl("https://discord.com/channels/123/456"), "discord://-/channels/123/456");
  assert.equal(discordAppUrl("https://discord.com/channels/123/456/789?foo=1"), "discord://-/channels/123/456/789");
  assert.equal(discordAppUrl("https://discord.gg/virtual-oasis"), "discord://-/invite/virtual-oasis");
  assert.equal(discordAppUrl("https://discord.com/invite/AbC/"), "discord://-/invite/AbC");
});

test("OAuth and unrelated URLs stay in the browser", () => {
  assert.equal(discordAppUrl("https://discord.com/oauth2/authorize"), null);
  assert.equal(discordAppUrl("https://discord.gg.example.org/example"), null);
  assert.equal(discordAppUrl("https://vrchat.com/home"), null);
});
