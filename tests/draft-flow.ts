import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PrismaClient } from "@prisma/client";
import type { Client } from "discord.js";

export async function checkDraftFlow(db: PrismaClient, guildId: string, hostId: string) {
  const { startDraftServer } = await import("../apps/bot/src/draftServer");
  const dir = mkdtempSync(join(tmpdir(), "oasis-draft-"));
  const key = join(dir, "key");
  writeFileSync(key, "a".repeat(64));
  Object.assign(process.env, { DRAFT_KEY_FILE: key, OASIS_GUILD_ID: guildId, ROLE_EVENT_HOST_ID: "host", ROLE_MODERATOR_ID: "mod" });
  const roles = new Set<string>();
  const guestId = "920000000000000006";
  const guest = { id: guestId, nickname: "Shark", user: { id: guestId, username: "example", displayName: "Sample" } };
  const invites: string[] = [], removed: string[] = [];
  let visible = true;
  let uploads = 0, messages = 0, joined = "";
  let announcements = 0, draftEdits = 0, liveEdits = 0, signupEdits = 0;
  const deleted: string[] = [];
  const copies = new Map<string, any>();
  const thread = {
    permissionsFor: () => ({ has: () => true }), guildId, parentId: "draft", delete: async () => { deleted.push("draft"); },
    type: 11,
    messages: { cache: new Map(), fetch: async () => ({ id: "930000000000000002", edit: async () => { draftEdits++; } }) },
    id: "930000000000000001", isThread: () => true,
    setName: async (name: string) => ({ name }),
    members: { remove: async (id: string) => { removed.push(id); }, add: async (id: string) => { joined = id; invites.push(id); } },
    send: async (message: any) => {
      if (message.files) {
        uploads++;
        return { attachments: { first: () => ({ url: "https://cdn.discordapp.com/poster.png" }) } };
      }
      assert.ok(message.embeds[0].toJSON().fields.length);
      assert.ok(message.components.length);
      messages++;
      return { id: "930000000000000002", createMessageComponentCollector: () => ({ on() {} }) };
    },
  };
  const channel = { id: "draft", guildId, type: 0, permissionsFor: () => ({ has: () => true }),
    threads: { create: async () => {
      if (!messages) return thread;
      const id = String(930000000000000010n + BigInt(copies.size));
      const copy = { ...thread, id, delete: async () => { deleted.push(id); },
        send: async () => ({ id, createMessageComponentCollector: () => ({ on() {} }) }) };
      copies.set(id, copy);
      return copy;
    } }, client: { channels: { fetch: async () => thread } } };
  const signup = { id: "940000000000000003", edit: async () => { signupEdits++; return signup; } };
  const publishedThread = { permissionsFor: () => ({ has: () => visible }), guildId, parentId: "publish", isThread: () => true, delete: async () => { deleted.push("published"); }, id: "940000000000000002", type: 11, members: thread.members,
    messages: { cache: new Map(), fetch: async () => signup }, send: async () => signup };
  const announcement = { id: "940000000000000001", edit: async (payload: any) => { if (payload.embeds) liveEdits++; } };
  let calendarWrites = 0;
  const calendarMessage = { id: "940000000000000011", channel: { lastMessageId: "940000000000000011" },
    components: [], edit: async () => { calendarWrites++; } };
  const calendarChannel = { messages: { cache: new Map(), fetch: async () => calendarMessage },
    send: async () => { calendarWrites++; return calendarMessage; } };
  const publishingChannel = { isThread: () => false, isTextBased: () => true, id: "publish", guildId, type: 0,
    send: async (payload: any) => { if (!payload.embeds) return calendarChannel.send(); announcements++; return announcement; },
    messages: { cache: new Map(), delete: async (id: string) => { deleted.push(id); },
      fetch: async (id: string | object) => typeof id === "object" ? [
        { reference: { messageId: announcement.id }, delete: async () => { deleted.push("reply"); } },
        { reference: { messageId: "elsewhere" }, delete: async () => { deleted.push("unrelated"); } },
      ] : id === announcement.id ? announcement : calendarMessage },
    threads: { create: async () => publishedThread } };
  const channels = { cache: new Map([["publish", publishingChannel]]), fetch: async (id: string) =>
    copies.has(id) ? copies.get(id) : id === "calendar" ? calendarChannel : id === "draft" ? channel : id === "publish" ? publishingChannel : id === thread.id ? thread : publishedThread };
  const guild = { get client(): Client { return client; }, id: guildId, name: "Fixture", channels, memberCount: 1, members: { cache: new Map([[guestId, guest]]),
    fetch: async (input: any) => Array.isArray(input?.user) ? new Map([[hostId, {displayName: "Fixture"}]]) : input === guestId ? guest : ({ get guild(): any { return guild; }, id: typeof input === "object" && input ? (input as any).user : hostId, roles: { cache: roles }, displayName: "Test", user: { displayName: "Fixture", displayAvatarURL: () => "https://example.com/avatar.png" } }) } };
  const client = { channels, guilds: { cache: new Map(), fetch: async () => guild } } as unknown as Client;
  await db.guildConfig.create({ data: { id: guildId, draftChannelId: "draft", publishingVRCChannelId: "publish", publishingDiscordChannelId: "calendar", publishingMediaChannelId: "calendar", upcomingEventsChannelId: "calendar" } });
  const server = startDraftServer(client, 0, "127.0.0.1")!;
  try {
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const body = new FormData();
    const startTime = "2099-06-15T16:30:00.000Z";
    for (const [k, v] of Object.entries({ type: "VRCHAT", subtype: "SOCIAL", scope: "Group+",
      title: "Test draft", activity: "Test world", description: "Details", capacityCap: "16",
      lengthMinutes: "90", startTime, requirements: "medium", platforms: "PCVR", hostId: "forged" })) body.set(k, v);
    body.append("platforms", "Android");
    body.set("poster", new Blob([Buffer.from("89504e470d0a1a0a","hex")]), "poster.png");
    const send = (secret = "a".repeat(64)) => fetch("http://127.0.0.1:" + address.port + "/drafts", {
      method: "POST", body, headers: { authorization: "Bearer " + secret, "x-host-id": hostId, "x-request-id": "b".repeat(36) },
    });
    const leaderboard = () => fetch("http://127.0.0.1:" + address.port + "/cookies/leaderboard", {
      method: "POST", headers: { authorization: "Bearer " + "a".repeat(64), "x-host-id": hostId, "x-request-id": crypto.randomUUID() },
    });
    const sample = Array.from({ length: 10 }, (_, i) => ({
      guildId, userId: String(950000000000000001n + BigInt(i)), cookies: 20 - i, lastCookieAttempt: new Date(),
    }));
    await db.cookiesUser.createMany({ data: sample });
    try {
      const board = await (await leaderboard()).json();
      assert.deepEqual(board.leaders.map((r: any) => r.cookies), [42, 42, 20, 19, 18, 17, 16, 15, 14, 13]);
      assert.equal(board.leaders[0].self, true);
      assert.equal(board.leaders[1].self, false);
      assert.ok(!("userId" in board.leaders[0]));
    } finally {
      await db.cookiesUser.deleteMany({ where: { guildId, userId: { in: sample.map(r => r.userId) } } });
    }
    assert.equal((await send("wrong")).status, 403);
    assert.equal((await send()).status, 403);
    roles.add("host");
    const lookup = async (fields: Record<string, string>, user = hostId) => {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, value);
      return fetch("http://127.0.0.1:" + address.port + "/drafts/cohosts", {
        method: "POST", body: data, headers: { authorization: "Bearer " + "a".repeat(64), "x-host-id": user, "x-request-id": crypto.randomUUID() },
      });
    };
    for (const query of ["shark", "@example", "Sample", guestId, "<@" + guestId + ">"]) {
      assert.equal((await (await lookup({ query })).json()).members[0].id, guestId);
    }
    for (const invalid of [[hostId], [guestId, guestId], ["unknown"], Array.from({length: 26}, (_, i) => String(950000000000000000n + BigInt(i)))]) {
      body.set("cohosts", JSON.stringify(invalid));
      assert.equal((await send()).status, 400);
    }
    body.set("cohosts", JSON.stringify([guestId]));
    const response = await send();
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.deepEqual(await (await send()).json(), result);
    assert.deepEqual([uploads, messages, joined], [1, 1, guestId]);
    assert.deepEqual(invites, [hostId, guestId]);
    const event = await db.event.findUniqueOrThrow({ where: { id: result.id } });
    const attendance = (action: string, user = guestId) => fetch("http://127.0.0.1:" + address.port + "/attendance/" + event.id + "/" + action, {
      method: "POST", headers: { authorization: "Bearer " + "a".repeat(64), "x-host-id": user, "x-request-id": crypto.randomUUID() },
    });
    assert.equal(event.published, false);
    assert.equal((await attendance("details")).status, 404);
    assert.equal((await attendance("preview", "920000000000000009")).status, 404);
    const preview = await attendance("preview", hostId);
    assert.equal(preview.status, 200);
    const draftDetails = await preview.json();
    assert.equal(draftDetails.title, event.title);
    assert.equal(draftDetails.imageUrl, event.imageUrl);
    assert.equal(draftDetails.url, "https://discord.com/channels/" + guildId + "/" + thread.id);
    assert.equal(event.hostId, hostId);
    assert.equal(event.startTime.toISOString(), startTime);
    assert.equal(event.draftThreadId, thread.id);
    assert.equal(event.draftThreadMessageId, "930000000000000002");
    assert.equal(event.imageUrl, "https://cdn.discordapp.com/poster.png");
    assert.deepEqual(JSON.parse(event.platforms!), ["PCVR", "Android"]);

    const change = (action: string, user = hostId, requestId = crypto.randomUUID(), targetId = event.id) =>
      fetch("http://127.0.0.1:" + address.port + "/drafts/" + targetId + "/" + action, {
        method: "POST", body, headers: { authorization: "Bearer " + "a".repeat(64), "x-host-id": user, "x-request-id": requestId },
      });
    const readCohosts = async () => (await db.cohostsOnEvent.findMany({ where: { eventId: event.id } })).map(row => row.userId);
    assert.deepEqual(await readCohosts(), [guestId]);
    const fields = { eventId: String(event.id), version: event.updatedAt.toISOString() };
    assert.equal((await lookup(fields, "920000000000000009")).status, 404);
    assert.equal((await (await lookup(fields)).json()).members[0].name, "Shark");
    body.set("cohosts", "[]");
    body.delete("poster");
    body.set("version", event.updatedAt.toISOString());
    body.set("title", "Revised draft");
    assert.equal((await change("edit", "920000000000000009")).status, 404);
    assert.equal((await change("publish", "920000000000000009")).status, 404);
    const expireCooldown = async () => {
      const ready = await db.event.update({ where: { id: event.id }, data: { lastTitleChangeTime: new Date(Date.now() - 300000) } });
      body.set("version", ready.updatedAt.toISOString());
    };
    assert.equal((await change("edit")).status, 429, "initial thread rename starts the cooldown");
    assert.deepEqual(await readCohosts(), [guestId]);
    await expireCooldown();
    assert.equal((await change("edit")).status, 201);
    const read = () => db.event.findUniqueOrThrow({ where: { id: event.id } });
    assert.deepEqual(await readCohosts(), []);
    const edited = await read();
    assert.equal(edited.title, "Revised draft");
    assert.equal(edited.imageUrl, event.imageUrl);
    assert.equal(edited.published, false);
    assert.equal((await change("publish")).status, 409, "reject stale versions");
    body.set("version", edited.updatedAt.toISOString());
    const token = crypto.randomUUID();
    assert.equal((await change("publish", hostId, token)).status, 201);
    assert.equal((await change("publish", hostId, token)).status, 200);
    assert.equal((await attendance("preview", hostId)).status, 404);
    const live = await read();
    assert.ok(live.published);
    assert.equal(live.publishedThreadMessageId, signup.id);
    body.set("version", live.updatedAt.toISOString());
    assert.equal((await change("publish")).status, 409);
    await db.eventSignUps.create({ data: { userId: hostId, eventId: event.id } });
    body.set("cohosts", JSON.stringify([guestId]));
    body.set("title", "Revised live event");
    assert.equal((await change("edit")).status, 429, "publishing must not reset the rename limit");
    assert.equal((await read()).title, "Revised draft");
    await expireCooldown();
    assert.equal((await change("edit")).status, 201);
    assert.equal((await read()).title, "Revised live event");
    assert.equal(await db.eventSignUps.count({ where: { eventId: event.id } }), 1);
    assert.ok(calendarWrites >= 4, "Community calendars updated");
    assert.deepEqual([announcements, draftEdits, liveEdits, signupEdits], [1, 3, 1, 1]);
    assert.deepEqual(await readCohosts(), [guestId]);
    assert.deepEqual(invites.slice(-2), [guestId, guestId]);
    const { syncCohostsToDatabase } = await import("../apps/bot/src/helpers/publishEvent");
    body.set("version", (await read()).updatedAt.toISOString());
    await syncCohostsToDatabase(event.id, "");
    assert.equal((await change("edit")).status, 409);
    assert.deepEqual(await readCohosts(), []);
    await syncCohostsToDatabase(event.id, guestId);
    body.delete("cohosts");
    assert.equal((await attendance("join", hostId)).status, 409);
    assert.equal((await attendance("join")).status, 409);
    const attendee = "920000000000000008";
    visible = false;
    assert.equal((await attendance("join", attendee)).status, 404);
    visible = true;
    roles.clear();
    const cap = (await read()).capacityCap;
    await db.event.update({ where: { id: event.id }, data: { capacityCap: 1 } });
    const details = await (await attendance("details", attendee)).json();
    assert.equal(details.hosting, false);
    assert.deepEqual(details.cohosts, ["Shark"]);
    assert.equal(details.position, null);
    const waited = await (await attendance("join", attendee)).json();
    assert.equal(waited.position, 2);
    assert.equal(waited.waiting.length, 1);
    assert.equal(waited.warning, undefined);
    assert.equal(joined, attendee);
    assert.equal((await (await attendance("join", attendee)).json()).signupCount, 2);
    assert.ok(await db.user.findUnique({ where: { id: attendee } }));
    await db.eventSignUps.deleteMany({ where: { eventId: event.id, userId: hostId } });
    assert.equal((await (await attendance("details", attendee)).json()).position, 1);
    const left = await (await attendance("withdraw", attendee)).json();
    assert.equal(left.signupCount, 0);
    assert.equal(left.position, null);
    assert.deepEqual(removed, [attendee]);
    await db.event.update({ where: { id: event.id }, data: { capacityCap: cap } });
    await db.eventSignUps.create({ data: { eventId: event.id, userId: hostId } });
    roles.add("host");
    const source = await read();
    body.set("version", source.updatedAt.toISOString());
    body.set("newTitle", "Another game night");
    body.set("newStart", "2099-07-01T18:00:00.000Z");
    assert.equal((await change("duplicate", "920000000000000009")).status, 404);
    const copyKey = crypto.randomUUID();
    const duplicate = await change("duplicate", hostId, copyKey);
    assert.equal(duplicate.status, 201);
    const createdCopy = await duplicate.json();
    assert.deepEqual(await (await change("duplicate", hostId, copyKey)).json(), createdCopy);
    const copy = await db.event.findUniqueOrThrow({ where: { id: createdCopy.id }, include: { cohosts: true, signups: true } });
    assert.deepEqual([copy.title, copy.startTime.toISOString(), copy.published, copy.publishedThreadId],
      ["Another game night", "2099-07-01T18:00:00.000Z", false, null]);
    assert.deepEqual([copy.imageUrl, copy.platforms, copy.description, copy.capacityCap, copy.hostId],
      [source.imageUrl, source.platforms, source.description, source.capacityCap, hostId]);
    assert.deepEqual([copy.signups.length, copy.cohosts.length, copies.size], [0, 0, 1]);
    assert.deepEqual(await read(), source);
    body.delete("newTitle"); body.delete("newStart");
    body.set("version", copy.updatedAt.toISOString());
    const copyOfDraft = await change("duplicate", hostId, crypto.randomUUID(), copy.id);
    assert.equal(copyOfDraft.status, 201);
    const secondCopy = await db.event.findUniqueOrThrow({ where: { id: (await copyOfDraft.json()).id } });
    assert.deepEqual([secondCopy.title, secondCopy.startTime], [copy.title, copy.startTime]);
    body.set("confirmDelete", String(copy.id));
    assert.equal((await change("delete", hostId, crypto.randomUUID(), copy.id)).status, 403);
    roles.add("mod");
    assert.equal((await change("delete", hostId, crypto.randomUUID(), copy.id)).status, 201);
    assert.deepEqual(deleted, [copy.draftThreadId]);
    body.set("version", source.updatedAt.toISOString());
    assert.equal((await change("delete")).status, 400, "wrong confirmation");
    body.set("confirmDelete", String(source.id));
    assert.equal((await change("delete", "920000000000000009")).status, 404);
    body.set("version", "2001-01-01T00:00:00.000Z");
    assert.equal((await change("delete")).status, 409);
    assert.deepEqual(await read(), source);
    body.set("version", source.updatedAt.toISOString());
    const removal = await change("delete");
    assert.equal(removal.status, 201);
    assert.deepEqual((await removal.json()).cleanupFailed, []);
    assert.deepEqual(deleted, [copy.draftThreadId, "reply", announcement.id, "published", "draft"]);
    assert.equal(await db.event.findUnique({ where: { id: event.id } }), null);
    assert.equal(await db.eventSignUps.count({ where: { eventId: event.id } }), 0);
    assert.ok(await db.event.findUnique({ where: { id: secondCopy.id } }));
  } finally {
    server.close();
    await db.guildConfig.delete({ where: { id: guildId } });
    unlinkSync(key);
    rmdirSync(dir);
  }
}
