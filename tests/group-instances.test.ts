import assert from "node:assert/strict";
import { test } from "node:test";
import axios from "axios";
import { prisma } from "@oasis/database";
import { oasisGroupId } from "@oasis/shared";
import { instanceFeed, summarizeInstances } from "../apps/bot/src/helpers/groupInstances";

const location = "wrld_11111111-2222-3333-4444-555555555555:123~group(" + oasisGroupId + ")~groupAccessType(plus)~region(eu)~nonce(secret)";
const row = { location, instanceId: "123", memberCount: 3, world: { name: "Test lounge", authorId: "private" } };

test("instance summaries omit locations and private fields, filter restrictions and deduplicate", () => {
  assert.deepEqual(summarizeInstances([
    row, row, null, { ...row, location: location.replace(oasisGroupId, "grp_other") },
    { ...row, location: location.replace("plus", "unknown") },
    { ...row, location: location.replace("plus", "members"), roleIds: ["restricted"] },
    { ...row, location: location + "~private" },
    { ...row, location: location.replace("123", "456"), closedAt: "2026-01-01" },
    { ...row, location: location.replace("plus", "public"), memberCount: 8 },
  ]), [
    { world: "Test lounge", members: 8, region: "Europe", access: "Group public", joinUrl: null },
    { world: "Test lounge", members: 3, region: "Europe", access: "Group+", joinUrl: null },
  ]);
  assert.deepEqual(summarizeInstances([]), []);
  assert.throws(() => summarizeInstances({ error: "Invalid response" }));
});

test("Join opens the exact group instance in the running VRChat client", () => {
  for (const access of ["members", "plus", "public"]) {
    const id = location.split("~nonce")[0].replace("plus", access);
    const [summary] = summarizeInstances([{ ...row, location: id }]);
    const url = new URL(summary.joinUrl!);
    assert.equal(url.protocol, "vrchat:");
    assert.equal(url.hostname, "launch");
    assert.equal(url.searchParams.get("id"), id);
    assert.equal(url.searchParams.get("attach"), "1");
    assert.equal(summarizeInstances([{ ...row, location: id + "&extra=1" }])[0].joinUrl, null);
  }
});

test("the local group override changes both lookup and filtering without affecting production", async t => {
  const group = "grp_11111111-2222-3333-4444-555555555555";
  const localRow = { ...row, location: location.replace(oasisGroupId, group), world: { name: "Local world" } };
  const original = prisma.guildConfig.findUnique;
  const env = process.env;
  t.after(() => { prisma.guildConfig.findUnique = original; process.env = env; });
  process.env = { ...env, OASIS_LOCAL_TEST: "1", VRC_TEST_GROUP_ID: group };
  Object.assign(prisma.guildConfig, { findUnique: async () => ({ vrcLoginToken: "auth=fake", vrcGroupId: null }) });
  const get = t.mock.method(axios, "get", async () => ({ status: 200, data: [row, localRow] }));
  assert.deepEqual((await instanceFeed("guild")())?.map(x => x.world), ["Local world"]);
  assert.ok(get.mock.calls[0].arguments[0].endsWith("/groups/" + group + "/instances"));
  process.env.OASIS_LOCAL_TEST = "0";
  assert.deepEqual((await instanceFeed("guild")())?.map(x => x.world), ["Test lounge"]);
  assert.ok(get.mock.calls[1].arguments[0].endsWith("/groups/" + oasisGroupId + "/instances"));
});

test("dashboard viewers share VRChat requests and failed sessions are distinct from empty groups", async t => {
  let cookie: string | null = null;
  const original = prisma.guildConfig.findUnique;
  t.after(() => { prisma.guildConfig.findUnique = original; });
  Object.assign(prisma.guildConfig, { findUnique: async () => ({ vrcLoginToken: cookie, vrcGroupId: oasisGroupId }) });
  const get = t.mock.method(axios, "get", async () => ({ status: 200, data: [row] }));
  assert.equal(await instanceFeed("guild")(), null);
  assert.equal(get.mock.callCount(), 0);
  cookie = "auth=fake";
  const feed = instanceFeed("guild");
  const [first, second] = await Promise.all([feed(), feed()]);
  assert.equal(first?.[0].members, 3);
  assert.deepEqual(first, second);
  assert.deepEqual(await feed(), first);
  assert.equal(get.mock.callCount(), 1);
  assert.ok(get.mock.calls[0].arguments[0].endsWith("/groups/" + oasisGroupId + "/instances"));
  get.mock.mockImplementation(async () => ({ status: 401, data: [] }));
  const expired = instanceFeed("guild");
  assert.equal(await expired(), null);
  assert.equal(await expired(), null);
  assert.equal(get.mock.callCount(), 2);
});
