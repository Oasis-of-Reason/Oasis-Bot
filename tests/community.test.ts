import { test } from "node:test";
import assert from "node:assert/strict";
import { canViewTeam, parsePlatforms, highestRole, ROLE_NAMES, isActiveEvent, isEventOngoing, eventLink, dayKey, type RoleIds } from "../packages/shared/src";

const roles = Object.fromEntries(ROLE_NAMES.map((name, i) => [name, String(100 + i)])) as RoleIds;
test("Team menu is limited to guides, moderators and admins", () => {
  assert.deepEqual(ROLE_NAMES.filter(canViewTeam), ["Community Guide", "Moderator", "Admin"]);
});
test("highest role follows the agreed hierarchy, with no member fallback", () => {
  assert.equal(highestRole([], roles), null);
  assert.equal(highestRole(["unrelated"], roles), null);
  assert.equal(highestRole([roles.Member, roles["Community Guide"], roles["Event Host"]], roles), "Community Guide");
  assert.equal(highestRole(Object.values(roles).reverse(), roles), "Admin");
  for (const role of ROLE_NAMES) assert.equal(highestRole([roles[role]], roles), role);
});
test("active calendar includes long ongoing events and excludes finished/unknown past events", () => {
  const now = new Date("2026-12-12T15:00:00Z");
  const long = { startTime: "2026-12-12T11:00:00Z", lengthMinutes: 300 };
  assert.equal(isActiveEvent(long, now), true); assert.equal(isEventOngoing(long, now), true);
  assert.equal(isActiveEvent({ ...long, lengthMinutes: 240 }, now), false);
  assert.equal(isActiveEvent({ ...long, lengthMinutes: null }, now), false);
  assert.equal(isActiveEvent({ ...long, lengthMinutes: 0 }, now), false);
  assert.equal(isActiveEvent({ startTime: "2026-12-12T16:00:00Z", lengthMinutes: null }, now), true);
  assert.equal(isEventOngoing({ startTime: now, lengthMinutes: 30 }, now), true);
});
test("calendar day grouping uses the viewer timezone across UK daylight saving", () => {
  assert.equal(dayKey("2026-06-20T23:30:00Z", "Europe/London"), "2026-06-21");
  assert.equal(dayKey("2026-12-12T23:30:00Z", "Europe/London"), "2026-12-12");
  assert.equal(dayKey("2026-10-25T01:30:00Z", "Europe/London"), "2026-10-25");
  assert.equal(dayKey("2026-06-20T23:30:00Z", "America/New_York"), "2026-06-20");
});
test("event links are restricted to Discord IDs and prefer published threads", () => {
  const event = { publishedThreadId: "123456789012345679", publishedChannelId: "123456789012345680", publishedChannelMessageId: "123456789012345681" };
  assert.equal(eventLink("123456789012345678", event), "https://discord.com/channels/123456789012345678/123456789012345679");
  assert.equal(eventLink("bad/../../guild", event), null);
  assert.equal(eventLink("123456789012345678", { ...event, publishedThreadId: "javascript:bad", publishedChannelId: null }), null);
});

test("VRChat platforms use a consistent order and accept older plain-text values", () => {
  assert.deepEqual(parsePlatforms('["Android","PCVR","Android"]'), ["PCVR", "Android"]);
  assert.deepEqual(parsePlatforms('["PCVR"]'), ["PCVR"]);
  assert.deepEqual(parsePlatforms('["Android"]'), ["Android"]);
  assert.deepEqual(parsePlatforms("pcvr, android"), ["PCVR", "Android"]);
  assert.deepEqual(parsePlatforms("Android"), ["Android"]);
  assert.deepEqual(parsePlatforms(null), []);
  assert.deepEqual(parsePlatforms('["unknown", null]'), []);
});
