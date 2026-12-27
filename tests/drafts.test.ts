import { test } from "node:test";
import assert from "node:assert/strict";
import { canDeleteEvent, canHost, ROLE_NAMES, parseDraft } from "../packages/shared/src";
import { localStarts } from "../apps/web/src/lib/local-time";

test("only host and higher roles can create drafts", () => {
  assert.deepEqual(ROLE_NAMES.map(canHost), [false, true, true, true, true]);
});

test("only moderators and admins can delete hosted events", () => {
  assert.deepEqual(ROLE_NAMES.map(canDeleteEvent), [false, false, false, true, true]);
});

test("multiline descriptions keep the same 4000-character limit after multipart submission", async () => {
  const data = new FormData();
  const description = "a".repeat(3998) + "\nb";
  for (const [key, value] of Object.entries({ title: "Game night", type: "DISCORD", subtype: "GAMING",
    description, activity: "Games", lengthMinutes: "60", capacityCap: "0", startTime: "2099-01-01T14:00:00.000Z" })) data.set(key, value);
  assert.equal(parseDraft(data).description, description);
  const submitted = await new Response(data).formData();
  assert.equal(parseDraft(submitted).description, description);
  data.set("description", description + "c");
  const tooLong = await new Response(data).formData();
  assert.throws(() => parseDraft(tooLong), /Invalid description/);
});

test("VRChat options, limits, and Discord-specific clearing", () => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ title: "Game night", type: "VRCHAT", subtype: "GAMING",
    description: "Play together", activity: "Games", lengthMinutes: "60", capacityCap: "0",
    requirements: "poor", scope: "Group+", startTime: "2099-01-01T14:00:00.000Z" })) data.set(key, value);
  assert.throws(() => parseDraft(data));
  data.append("platforms", "PCVR");
  data.append("platforms", "Android");
  assert.deepEqual(parseDraft(data).platforms, ["PCVR", "Android"]);
  assert.equal(parseDraft(data).scope, "Group+");
  data.set("scope", "public");
  assert.throws(() => parseDraft(data));
  data.set("type", "DISCORD");
  assert.deepEqual(parseDraft(data).platforms, []);
  assert.equal(parseDraft(data).scope, "");
  for (const [key, value] of Object.entries({ title: "a".repeat(91), activity: "a".repeat(51), description: "a".repeat(4001),
    lengthMinutes: "-1", capacityCap: "43201", subtype: "missing", startTime: "2000-01-01T12:00:00.000Z" })) {
    const original = data.get(key)!;
    data.set(key, value);
    assert.throws(() => parseDraft(data));
    data.set(key, original);
  }
});

test("local times handle summer offsets, skipped times and both clock-change choices", () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = "Europe/London";
    assert.equal(localStarts("2027-07-10", "20:30")[0].toISOString(), "2027-07-10T19:30:00.000Z");
    assert.deepEqual(localStarts("2027-03-28", "01:30"), []);
    assert.deepEqual(localStarts("2027-10-31", "01:30").map(d => d.toISOString()),
      ["2027-10-31T00:30:00.000Z", "2027-10-31T01:30:00.000Z"]);
    process.env.TZ = "Asia/Kathmandu";
    assert.equal(localStarts("2027-07-10", "20:30")[0].toISOString(), "2027-07-10T14:45:00.000Z");
  } finally { if (previous) process.env.TZ = previous; else delete process.env.TZ; }
});
