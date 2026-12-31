import { test } from "node:test";
import assert from "node:assert/strict";
import { ChannelType, type Client, type Guild, type GuildMember, type TextChannel } from "discord.js";
import axios from "axios";
import sharp from "sharp";
import { vrcEventLink } from "@oasis/shared";

const groupId = "grp_10000000-0000-0000-0000-000000000000";
const calendar = "cal_20000000-0000-0000-0000-000000000000";
const link = "https://vrchat.com/home/group/" + groupId + "/calendar/" + calendar;

test("only complete group calendar IDs become VRChat event links", () => {
  const event = { vrcGroupId: groupId, vrcCalenderEventId: calendar };
  assert.equal(vrcEventLink(event), link);
  assert.equal(vrcEventLink({ ...event, vrcGroupId: null }), null);
  assert.equal(vrcEventLink({ ...event, vrcCalenderEventId: calendar + "/other" }), null);
});

const url = process.env.OASIS_TEST_DATABASE_URL;
if (url) {
  const db = new URL(url);
  assert.equal(process.env.ALLOW_DISPOSABLE_DATABASE_TESTS, "1");
  assert.ok(["127.0.0.1", "localhost"].includes(db.hostname) && db.port && db.port !== "3306");
  db.username = "oasis_bot";
  db.password = "";
  process.env.DATABASE_URL = db.href;
}

test("poster conversion preserves aspect ratio, strips metadata and rejects non-images", async () => {
  const { posterPng } = await import("../apps/bot/src/helpers/vrcPosters");
  const input = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "purple" } })
    .withMetadata().jpeg().toBuffer();
  const result = await sharp(await posterPng(input)).metadata();
  assert.equal(result.format, "png");
  assert.equal(result.width, 1920);
  assert.equal(result.height, 960);
  assert.equal(result.exif, undefined);
  await assert.rejects(posterPng(Buffer.from("not an image")), /valid PNG/);
});

test("VRChat logo scales with poster width at the bottom left of a centred 16:9 crop", async () => {
  const { posterPng } = await import("../apps/bot/src/helpers/vrcPosters");
  for (const [width, height, size] of [[1920, 1080, 256], [1920, 720, 256], [1080, 1080, 144], [608, 1080, 81], [960, 540, 128], [1920, 100, 96]]) {
    const source = await sharp({ create: { width, height, channels: 4, background: "transparent" } }).png().toBuffer();
    const { data, info } = await sharp(await posterPng(source)).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [width, height]);
    const h = Math.min(height, width * 9 / 16);
    const x = Math.floor((width - h * 16 / 9) / 2) + Math.round(h / 45);
    const y = Math.floor((height + h) / 2) - Math.round(h / 45) - size;
    let visible = 0;
    for (let i = 0; i < data.length; i++) {
      if (!data[i]) continue;
      const col = i % width, row = Math.floor(i / width);
      assert.ok(col >= x && col < x + size && row >= y && row < y + size);
      visible++;
    }
    assert.ok(visible > size * size * 0.1);
  }
});

test("VRChat publishing, updates and cleanup with disposable MySQL and simulated APIs", { skip: !url }, async t => {
  const env = process.env;
  process.env = { ...env, OASIS_LOCAL_TEST: "1", VRC_TEST_GROUP_ID: groupId };
  const adapter = axios.defaults.adapter;
  const { prisma } = await import("@oasis/database");
  const { manageEvent } = await import("../apps/bot/src/helpers/manageEvent");
  const { sweepVrcPosters, publishVrcLocked } = await import("../apps/bot/src/helpers/vrcPublishing");
  const guildId = "970000000000000001";
  const hostId = "980000000000000001";
  const publishedThreadId = "980000000000000002";
  const thread = { guildId, id: publishedThreadId, type: ChannelType.PublicThread, parentId: "parent",
    permissionsFor: () => ({ has: () => true }) };
  const guild = { id: guildId, members: { cache: new Map([[hostId, { displayName: "Host" }]]) },
    channels: { cache: new Map(), fetch: async (id: string) => id === publishedThreadId ? thread : null } } as unknown as Guild;
  const member = { id: hostId, guild } as GuildMember;
  const where = { guildId };
  t.after(async () => {
    axios.defaults.adapter = adapter;
    process.env = env;
    await prisma.vrcEventPoster.deleteMany({ where });
    await prisma.event.deleteMany({ where });
    await prisma.guildConfig.deleteMany({ where: { id: guildId } });
    await prisma.$disconnect();
  });
  await prisma.guildConfig.create({ data: { id: guildId, vrcGroupId: groupId, vrcLoginToken: "auth=test" } });
  const startTime = new Date(Date.now() + 7200000);
  const attachment = (id: number) => "https://cdn.discordapp.com/attachments/123/" + id + "/poster.jpg?ex=ffffffff";
  const data = { guildId, hostId, publishedThreadId, publishedChannelId: "parent", draftChannelId: "draft", draftThreadId: "thread", title: "Poster test",
    type: "VRCHAT" as const, subtype: "SOCIAL" as const, published: true, startTime, lengthMinutes: 60,
    capacityBase: 0, capacityCap: 10, platforms: '["PCVR","Android"]', imageUrl: attachment(1) };
  const event = await prisma.event.create({ data });
  const calls: string[] = [];
  const bodies: any[] = [];
  const deleted: string[] = [];
  const file = (n: number) => "file_30000000-0000-0000-0000-00000000000" + n;
  const input = await sharp({ create: { width: 60, height: 30, channels: 3, background: "purple" } }).jpeg().toBuffer();
  let uploads = 0, uploadStatus = 200, calendarStatus = 200, deleteStatus = 200;
  let draft: boolean | undefined = false;
  axios.defaults.adapter = async config => {
    const reply = (data: unknown, status = 200) => ({ config, status, data, headers: {}, statusText: "" });
    const path = config.url!;
    calls.push(config.method + " " + path);
    if (path.startsWith("https://cdn.discordapp.com/")) {
      assert.equal(config.headers.Cookie, undefined);
      assert.equal(config.maxRedirects, 0);
      return reply(input);
    }
    assert.equal(config.headers.Cookie, "auth=test");
    if (path === "/file/image") {
      assert.equal(config.data.get("tag"), "gallery");
      const poster = config.data.get("file");
      assert.equal(poster.type, "image/png");
      assert.equal((await sharp(Buffer.from(await poster.arrayBuffer())).metadata()).format, "png");
      return uploadStatus === 200 ? reply({ id: file(++uploads) }) : reply({}, uploadStatus);
    }
    if (config.method === "delete") {
      deleted.push(path);
      return reply({}, deleteStatus);
    }
    if (config.method === "get") return reply({ id: calendar, isDraft: false });
    bodies.push(JSON.parse(config.data));
    return reply({ id: calendar, isDraft: draft }, calendarStatus);
  };
  const form = new FormData();
  form.set("version", event.updatedAt.toISOString());
  const publish = (host: string) => manageEvent({} as Client, guild, host, event.id, "vrchat", form, {} as TextChannel, false);
  await assert.rejects(publish("someone-else"), /not found/);
  await assert.rejects(publishVrcLocked(guild, { ...event, published: false }), /Discord first/);
  await assert.rejects(publishVrcLocked(guild, { ...event, type: "DISCORD" }), /Discord first/);
  await assert.rejects(publishVrcLocked(guild, { ...event, startTime: new Date(0) }), /upcoming/);
  await assert.rejects(publishVrcLocked(guild, { ...event, imageUrl: "https://example.org/poster.png" }), /attachment/);
  assert.deepEqual(calls, []);
  assert.deepEqual(await publish(hostId), { id: event.id, vrcUrl: link });
  assert.deepEqual(calls, ["get " + attachment(1), "post /file/image", "post /calendar/" + groupId + "/event"]);
  assert.equal(bodies[0].imageId, file(1));
  assert.equal(bodies[0].isDraft, false);
  assert.deepEqual(bodies[0].platforms, ["standalonewindows", "android"]);
  const id = event.id;
  const current = () => prisma.event.findUniqueOrThrow({ where: { id } });
  const saved = await current();
  assert.equal(vrcEventLink(saved), link);
  const { eventDetails } = await import("../apps/bot/src/helpers/attendance");
  const { browseEvents } = await import("../apps/bot/src/helpers/browseEvents");
  assert.equal((await eventDetails(member, id)).vrcUrl, link);
  assert.equal((await browseEvents(member, 1, "all")).events[0].vrcUrl, link);
  await assert.rejects(publishVrcLocked(guild, saved), /five minutes/);
  const reset = (imageUrl: string) => prisma.event.update({ where: { id }, data: { imageUrl, lastVrcUpdateTime: null } });
  await publishVrcLocked(guild, await reset(attachment(1)));
  assert.equal(calls.at(-1), "put /calendar/" + groupId + "/" + calendar + "/event");
  assert.equal(bodies.at(-1).isDraft, false);
  assert.equal(uploads, 1);
  await publishVrcLocked(guild, await reset(attachment(2)));
  assert.equal(bodies.at(-1).imageId, file(2));
  await sweepVrcPosters(guildId);
  assert.deepEqual(deleted, ["/file/" + file(1)]);
  calendarStatus = 400;
  await assert.rejects(publishVrcLocked(guild, await reset(attachment(3))), /HTTP 400/);
  assert.equal(deleted.at(-1), "/file/" + file(3));
  assert.equal((await current()).vrcImageId, file(2));
  await prisma.vrcEventPoster.updateMany({ where, data: { deleteAfter: new Date(0) } });
  await sweepVrcPosters(guildId);
  assert.equal(deleted.length, 2, "keep an active event even if the stored expiry has passed");
  await prisma.event.update({ where: { id }, data: { startTime: new Date(0) } });
  await prisma.vrcEventPoster.updateMany({ where, data: { deleteAfter: new Date(0) } });
  deleteStatus = 429;
  await sweepVrcPosters(guildId);
  assert.equal(await prisma.vrcEventPoster.count({ where }), 1);
  deleteStatus = 404;
  await sweepVrcPosters(guildId);
  assert.equal(await prisma.vrcEventPoster.count({ where }), 0);
  assert.equal(deleted.at(-1), "/file/" + file(2));
  assert.equal(vrcEventLink(await current()), link);
  assert.equal((await current()).vrcImageId, null);
  calendarStatus = 200;
  const fallback = await prisma.event.create({ data: { ...data, imageUrl: null } });
  await publishVrcLocked(guild, fallback);
  assert.match(bodies.at(-1).imageId, /^file_/);
  assert.equal(uploads, 3);
  assert.equal(await prisma.vrcEventPoster.count({ where }), 0, "default files must never be scheduled for deletion");
  const manual = await prisma.event.create({ data });
  await publishVrcLocked(guild, manual, { imageId: file(8) });
  assert.equal(bodies.at(-1).imageId, file(8));
  assert.equal(await prisma.vrcEventPoster.count({ where }), 0);
  uploadStatus = 400;
  const before = bodies.length;
  const unposted = await prisma.event.create({ data });
  await assert.rejects(publishVrcLocked(guild, unposted), /gallery capacity/);
  assert.equal(bodies.length, before, "do not silently publish with a generic image");
  uploadStatus = 200;
  await publishVrcLocked(guild, unposted);
  await prisma.event.delete({ where: { id: unposted.id } });
  await prisma.vrcEventPoster.updateMany({ where, data: { deleteAfter: new Date(0) } });
  deleteStatus = 200;
  await sweepVrcPosters(guildId);
  assert.equal(deleted.at(-1), "/file/" + file(4), "cleanup survives local event deletion");
  assert.equal(await prisma.vrcEventPoster.count({ where }), 0);
  draft = true;
  const retry = await prisma.event.create({ data: { ...data, imageUrl: null } });
  await assert.rejects(publishVrcLocked(guild, retry), /kept this event as a draft/);
  const pending = await prisma.event.findUniqueOrThrow({ where: { id: retry.id } });
  assert.equal(pending.vrcCalenderEventId, calendar);
  assert.equal(pending.lastVrcUpdateTime, null);
  draft = undefined;
  await publishVrcLocked(guild, pending);
  assert.deepEqual(calls.slice(-2), ["put /calendar/" + groupId + "/" + calendar + "/event",
    "get /calendar/" + groupId + "/" + calendar]);
});
