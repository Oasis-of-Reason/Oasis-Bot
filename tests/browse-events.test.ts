import { test } from "node:test";
import assert from "node:assert/strict";
import { ChannelType, type GuildMember, type AnyThreadChannel } from "discord.js";
import { eventPoster } from "../apps/bot/src/helpers/eventPoster";
import { prisma } from "@oasis/database";
import { browseEvents } from "../apps/bot/src/helpers/browseEvents";
import { changeAttendance, eventDetails } from "../apps/bot/src/helpers/attendance";

test("expired events allow details with thread access but never attendance changes", async t => {
  let visible = true;
  const member = {
    id: "guest", guild: { id: "guild", members: { cache: new Map([["host", { displayName: "Host" }]]) },
      channels: { fetch: async () => ({
        type: ChannelType.PublicThread, guildId: "guild", parentId: "channel",
        permissionsFor: () => ({ has: () => visible }),
      }) },
    },
  } as unknown as GuildMember;
  const original = prisma.event.findFirst;
  Object.assign(prisma.event, { findFirst: async () => ({
    id: 1, guildId: "guild", publishedThreadId: "thread", publishedChannelId: "channel",
    startTime: new Date(0), lengthMinutes: 60, title: "Past event", hostId: "host",
    cohosts: [], signups: [], imageUrl: null, platforms: null,
  }) });
  t.after(() => { prisma.event.findFirst = original; });
  assert.equal((await eventDetails(member, 1)).title, "Past event");
  for (const join of [true, false]) {
    await assert.rejects(changeAttendance(member, 1, join), /no longer available/);
  }
  visible = false;
  await assert.rejects(eventDetails(member, 1), /no longer available/);
});

test("expired posters use a matching refreshed attachment and reuse the lookup", async t => {
  const path = "https://cdn.discordapp.com/attachments/123/456/poster.png";
  const fresh = path + "?ex=ffffffff";
  const fetch = t.mock.fn(async () => ({ embeds: [
    { image: { url: path + ".other" } }, { image: { url: fresh } },
  ] }));
  const thread = { id: "test", messages: { fetch } } as unknown as AnyThreadChannel;
  const event = { imageUrl: path + "?ex=1", publishedThreadMessageId: "123" };
  assert.equal(await eventPoster(thread, event), fresh);
  assert.equal(await eventPoster(thread, event), fresh);
  assert.equal(fetch.mock.callCount(), 1);
});

test("event browsing pages published events within the guild and gates extra details on Discord access", async t => {
  const guildId = "100000000000000000";
  const member = {
    id: "200000000000000000",
    guild: { id: guildId, members: { cache: new Map([["other", { displayName: "Film Host" }]]) }, channels: { fetch: async (id: string) => ({
      type: ChannelType.PublicThread, guildId, parentId: "channel",
      permissionsFor: () => ({ has: () => id === "visible" }),
    }) } },
  } as unknown as GuildMember;
  const row = {
    id: 1, guildId, publishedChannelId: "channel", title: "Film night",
    startTime: new Date(0), publishedAt: null, description: "Full description",
    imageUrl: "https://cdn.discordapp.com/poster.png", hostId: "other",
    cohosts: [], signups: [{ id: 1 }], _count: { signups: 1 },
  };
  const count = t.mock.fn(async () => 22);
  const find = t.mock.fn(async () => [
    { ...row, publishedThreadId: "visible" },
    { ...row, id: 2, publishedThreadId: "hidden" },
  ]);
  const original = { count: prisma.event.count, findMany: prisma.event.findMany };
  Object.assign(prisma.event, { count, findMany: find });
  t.after(() => { Object.assign(prisma.event, original); });
  const result = await browseEvents(member, 99, "cinema");
  const query = find.mock.calls[0].arguments[0];
  assert.deepEqual(query.where, { guildId, published: true, subtype: "CINEMA" });
  assert.deepEqual(count.mock.calls[0].arguments[0].where, query.where);
  assert.deepEqual(query.orderBy, [{ publishedAt: "desc" }, { id: "desc" }]);
  assert.equal(query.skip, 20);
  assert.equal(query.take, 20);
  assert.equal(result.page, 2);
  assert.equal(result.events[0].host, "Film Host");
  assert.equal(result.events[1].host, null);
  assert.equal(result.events[0].description, row.description);
  assert.equal(result.events[0].imageUrl, row.imageUrl);
  assert.equal(result.events[0].participation, "signup");
  assert.equal(result.events[1].accessible, false);
  assert.equal(result.events[1].description, null);
  assert.equal(result.events[1].imageUrl, null);
  for (const filter of ["discord", "vrchat", "all"]) {
    await browseEvents(member, 1, filter);
    const firstPage = find.mock.calls.at(-1)!.arguments[0];
    assert.equal(firstPage.skip, 0);
    assert.equal(firstPage.where.type, filter === "all" ? undefined : filter.toUpperCase());
  }
  const originalQuery = prisma.$queryRaw;
  const active = t.mock.fn(async () => [{ id: 7 }, { id: 11 }]);
  Object.assign(prisma, { $queryRaw: active });
  t.after(() => { Object.assign(prisma, { $queryRaw: originalQuery }); });
  await browseEvents(member, 2, "vrchat", true);
  const upcoming = find.mock.calls.at(-1)!.arguments[0];
  assert.deepEqual(upcoming.where, { guildId, published: true, type: "VRCHAT", id: { in: [7, 11] } });
  assert.deepEqual(count.mock.calls.at(-1)!.arguments[0].where, upcoming.where);
  assert.equal(upcoming.skip, 20);
  assert.equal(active.mock.callCount(), 1);
});
