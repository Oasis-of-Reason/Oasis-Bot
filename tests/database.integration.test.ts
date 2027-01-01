import { test } from "node:test";
import assert from "node:assert/strict";

// Opt-in: the caller must supply credentials for a DISPOSABLE database.
// Unit-test runs never read .env and never connect implicitly.
const testUrl = process.env.OASIS_TEST_DATABASE_URL;
test("database integration: guild isolation, published visibility, cookies and least privilege", { skip: !testUrl }, async () => {
  assert.equal(process.env.ALLOW_DISPOSABLE_DATABASE_TESTS, "1", "Explicit disposable-database opt-in required");
  const parsed = new URL(testUrl!);
  assert.ok(["localhost", "127.0.0.1"].includes(parsed.hostname));
  assert.notEqual(parsed.port, "3306", "Do not use the normal MySQL port");
  process.env.DATABASE_URL = testUrl;
  const { PrismaClient } = await import("@prisma/client");
  const { prisma, getCalendarEvents, getCookieBalance, getCookieStanding } = await import("../packages/database/src");
  const guild = "910000000000000001", otherGuild = "910000000000000002";
  const user = "920000000000000001", otherUser = "920000000000000002";
  const now = new Date("2026-12-12T15:00:00Z");
  const admin = new PrismaClient({ datasourceUrl: testUrl });
  const websiteUrl = new URL(testUrl!); websiteUrl.username = "oasis_web"; websiteUrl.password = "";
  const website = new PrismaClient({ datasourceUrl: websiteUrl.toString() });
  const botUrl = new URL(testUrl!); botUrl.username = "oasis_bot"; botUrl.password = "";
  const bot = new PrismaClient({ datasourceUrl: botUrl.toString() });
  const data = { guildId: guild, draftChannelId: "draft", draftThreadId: "thread", title: "Upcoming published", type: "DISCORD" as const, subtype: "GAMING" as const, hostId: user, capacityCap: 20, capacityBase: 20, published: true, lengthMinutes: 60, startTime: new Date("2026-12-12T16:00:00Z") };
  try {
    const token = "auth=" + "x".repeat(512) + "; twoFactorAuth=test";
    await bot.guildConfig.upsert({
      where: { id: guild }, create: { id: guild, vrcLoginToken: "old" }, update: { vrcLoginToken: "old" },
    });
    await bot.guildConfig.update({ where: { id: guild }, data: { vrcLoginToken: token } });
    assert.equal((await bot.guildConfig.findUniqueOrThrow({ where: { id: guild } })).vrcLoginToken, token);
    await bot.guildConfig.delete({ where: { id: guild } });
    await admin.event.deleteMany({ where: { guildId: { in: [guild, otherGuild] } } });
    await admin.cookies.deleteMany({ where: { id: { in: [guild, otherGuild] } } });
    const description = "花札 🃏\n馬鹿っ花・こいこい";
    const first = await bot.event.create({ data: { ...data, description } });
    const { checkTitleCooldown, titleChange } = await import("../apps/bot/src/helpers/titleCooldown");
    const rename = (title: string, elapsed: number) => {
      const change = titleChange(true, new Date(+now + elapsed));
      return bot.event.updateMany({ where: { id: first.id, ...change.where }, data: { title, ...change.data } });
    };
    const race = await Promise.all([rename("First rename", 0), rename("Second rename", 0)]);
    assert.equal(race[0].count + race[1].count, 1);
    assert.throws(() => checkTitleCooldown(now, +now + 299999), /five minutes/);
    assert.equal((await rename("Too soon", 299999)).count, 0);
    const unchanged = titleChange(false);
    assert.equal((await bot.event.updateMany({ where: { id: first.id, ...unchanged.where }, data: { description, ...unchanged.data } })).count, 1);
    assert.equal((await rename(data.title, 300000)).count, 1);
    for (const client of [bot, website]) {
      const stored = await client.event.findUniqueOrThrow({ where: { id: first.id }, select: { description: true } });
      assert.equal(stored.description, description, "Event text must survive a full Unicode round trip");
    }
    const ongoing = await admin.event.create({ data: { ...data, title: "Long ongoing", startTime: new Date("2026-12-12T11:00:00Z"), lengthMinutes: 300 } });
    await admin.event.create({ data: { ...data, title: "Finished", startTime: new Date("2026-12-12T11:00:00Z"), lengthMinutes: 240 } });
    await admin.event.create({ data: { ...data, title: "Private draft", published: false } });
    await admin.event.create({ data: { ...data, title: "Other guild", guildId: otherGuild, hostId: otherUser } });
    await admin.eventSignUps.create({ data: { eventId: first.id, userId: user } });
    await admin.cookies.create({ data: { id: guild } }); await admin.cookies.create({ data: { id: otherGuild } });
    await admin.cookiesUser.createMany({ data: [
      { guildId: guild, userId: user, cookies: 42, lastCookieAttempt: now },
      { guildId: otherGuild, userId: user, cookies: 999, lastCookieAttempt: now },
      { guildId: guild, userId: otherUser, cookies: -3, lastCookieAttempt: now },
    ] });
    await admin.interestedSignUps.create({ data: { eventId: first.id, userId: otherUser } });
    assert.deepEqual((await getCalendarEvents(guild, now, user)).map(event => event.id), [ongoing.id, first.id]);
    assert.deepEqual((await getCalendarEvents(guild, now, user)).map(e => e.participation), ["host", "host"]);
    const cohost = "920000000000000007";
    await admin.cohostsOnEvent.create({ data: { eventId: first.id, userId: cohost } });
    assert.deepEqual((await getCalendarEvents(guild, now, cohost)).map(event => event.id), [first.id]);
    const fullCalendar = await getCalendarEvents(guild, now, cohost, false);
    assert.deepEqual(fullCalendar.map(e => [e.id, e.participation]), [[ongoing.id, undefined], [first.id, "cohost"]]);
    assert.deepEqual((await getCalendarEvents(guild, now, user, false)).map(e => e.participation), ["host", "host"]);
    assert.equal(await website.cohostsOnEvent.count({ where: { eventId: first.id, userId: cohost } }), 1);
    await assert.rejects(website.cohostsOnEvent.deleteMany({ where: { eventId: first.id } }));
    await admin.eventSignUps.create({ data: { eventId: ongoing.id, userId: cohost } });
    assert.deepEqual((await getCalendarEvents(guild, now, cohost)).map(event => event.id), [ongoing.id, first.id]);
    assert.deepEqual((await getCalendarEvents(guild, now, cohost)).map(e => e.participation), ["signup", "cohost"]);
    assert.deepEqual((await getCalendarEvents(guild, now, cohost, false)).map(e => e.participation), ["signup", "cohost"]);
    await admin.eventSignUps.create({ data: { eventId: first.id, userId: cohost } });
    const { getEventStats } = await import("../apps/web/src/lib/event-stats");
    const later = new Date("2026-12-12T18:00:00Z");
    const early = +new Date("2026-12-12T11:00:00Z");
    const afternoon = +data.startTime;
    assert.deepEqual(await getEventStats(guild, user, "Event Host", now, website),
      { attended: 1, minutes: 240, attendanceRank: 1, favourite: "GAMING", starts: [early], hosting: { minutes: 240, hosted: 1, guests: 0, uniqueGuests: 0 } });
    assert.deepEqual(await getEventStats(guild, user, "Admin", later, website),
      { attended: 3, minutes: 600, attendanceRank: 1, favourite: "GAMING", starts: [afternoon, early, early], hosting: { minutes: 600, hosted: 3, guests: 2, uniqueGuests: 1 } });
    assert.deepEqual(await getEventStats(guild, cohost, "Member", later, website),
      { attended: 2, minutes: 360, attendanceRank: 2, favourite: "GAMING", starts: [afternoon, early], hosting: null });
    assert.deepEqual(await getEventStats(guild, otherUser, "Community Guide", later, website),
      { attended: 0, minutes: 0, attendanceRank: null, favourite: null, starts: [], hosting: { minutes: 0, hosted: 0, guests: 0, uniqueGuests: 0 } });
    assert.deepEqual((await getCalendarEvents(guild, now, cohost)).map(e => e.participation), ["signup", "cohost"]);
    await admin.eventSignUps.deleteMany({ where: { eventId: first.id, userId: cohost } });
    assert.deepEqual(await getCalendarEvents(guild, now, otherUser), []);
    assert.deepEqual(await getCalendarEvents(otherGuild, now, user), []);
    const events = await getCalendarEvents(guild, now);
    assert.deepEqual(events.map(event => event.title), ["Long ongoing", "Upcoming published"]);
    assert.equal(events.find(event => event.id === first.id)?.signupCount, 1);
    assert.ok(events.every(event => !("participation" in event)));
    assert.ok(!("hostId" in events[0])); assert.ok(!("draftChannelId" in events[0]));
    assert.equal(await getCookieBalance(guild, user), 42);
    assert.equal(await getCookieBalance(otherGuild, user), 999);
    assert.equal(await getCookieBalance(guild, otherUser), -3);
    // Exercise the same upsert with the restricted website account.
    const select = { reminderMinutesBefore: true, reminderNotifications: true, eventStartingNotifications: true };
    await admin.user.deleteMany({ where: { id: user } });
    const initial = await website.user.upsert({
      where: { id: user }, create: { id: user, reminderMinutesBefore: 0 }, update: { reminderMinutesBefore: 0 }, select,
    });
    assert.deepEqual(initial, { reminderMinutesBefore: 0, reminderNotifications: true, eventStartingNotifications: true });
    await bot.user.update({ where: { id: user }, data: { reminderMinutesBefore: 45 } });
    await website.user.upsert({
      where: { id: user }, create: { id: user, reminderNotifications: false }, update: { reminderNotifications: false }, select,
    });
    assert.deepEqual(await bot.user.findUnique({ where: { id: user }, select }),
      { reminderMinutesBefore: 45, reminderNotifications: false, eventStartingNotifications: true });
    await assert.rejects(website.user.update({ where: { id: user }, data: { id: otherUser } }));
    await assert.rejects(website.user.delete({ where: { id: user } }));
    await assert.rejects(website.userSelfReminder.findMany());
    const tiedUser = "920000000000000009";
    await admin.cookiesUser.create({ data: { guildId: guild, userId: tiedUser, cookies: 42, lastCookieAttempt: now } });
    assert.deepEqual(await getCookieStanding(guild, user), { balance: 42, rank: 1, lastClaim: null });
    assert.deepEqual(await getCookieStanding(guild, tiedUser), { balance: 42, rank: 2, lastClaim: null });
    assert.deepEqual(await getCookieStanding(guild, otherUser), { balance: -3, rank: 3, lastClaim: null });
    const before = await admin.cookiesUser.count();
    assert.deepEqual(await getCookieStanding(guild, "930000000000000001"), { balance: 0, rank: null, lastClaim: null });
    assert.equal(await getCookieBalance(guild, "930000000000000001"), 0);
    assert.equal(await admin.cookiesUser.count(), before, "Viewing a missing balance must not create a user");
    assert.equal(await website.cookiesUser.count({ where: { guildId: guild, userId: user } }), 1);
    await assert.rejects(website.cookiesUser.updateMany({ where: { guildId: guild, userId: user }, data: { cookies: 999 } }));
    await assert.rejects(website.event.update({ where: { id: first.id }, data: { published: false } }));
    await assert.rejects(website.guildConfig.findMany());
    await bot.event.update({ where: { id: first.id }, data: { title: "Bot can edit events" } });
    await assert.rejects(bot.webSession.findMany());
    const id = "a".repeat(64);
    await website.webSession.create({ data: { id, guildId: guild, userId: user, displayName: "Fixture", role: "Member", accessToken: "encrypted-fixture", refreshToken: "encrypted-fixture", accessTokenExpiresAt: now, expiresAt: now } });
    await website.webSession.delete({ where: { id } });

    const { checkDraftFlow } = await import("./draft-flow");
    await checkDraftFlow(admin, guild, user);

    const { claimDailyCookies } = await import("../apps/bot/src/helpers/dailyCookies");
    const claimant = "930000000000000001";
    const claims = await Promise.all(Array.from({ length: 6 }, () => claimDailyCookies(guild, claimant, now, bot)));
    const winners = claims.filter(c => c.amount > 0);
    assert.equal(winners.length, 1);
    assert.equal(await getCookieBalance(guild, claimant), winners[0].amount);
    assert.equal((await getCookieStanding(guild, claimant)).lastClaim, "2026-12-12");
    assert.equal((await claimDailyCookies(guild, claimant, new Date("2026-12-12T23:59:59Z"), bot)).amount, 0);
    const next = await claimDailyCookies(guild, claimant, new Date("2026-12-13T00:00:00Z"), bot);
    assert.ok(next.amount > 0);
    assert.equal(await getCookieBalance(guild, claimant), winners[0].amount + next.amount);
    assert.ok((await claimDailyCookies(guild, tiedUser, now, bot)).amount > 0);

    // Run the real scheduler without contacting Discord. Only the third user accepts start DMs.
    const { runOnce } = await import("../apps/bot/src/reminders/reminderWorker");
    const { awardEventCookies } = await import("../apps/bot/src/helpers/cookieHelpers");
    const third = "920000000000000003";
    await admin.event.updateMany({ where: { guildId: { in: [guild, otherGuild] } }, data: { published: false } });
    await admin.user.update({ where: { id: user }, data: { eventStartingNotifications: false } });
    await admin.user.create({ data: { id: otherUser, eventStartingNotifications: false } });
    const live = await admin.event.create({
      data: { ...data, startTime: new Date(Date.now() - 10000), signups: { create: [{ userId: otherUser }, { userId: third }] } },
      include: { signups: true },
    });
    const attempts: string[] = [];
    const client = { users: { cache: new Map(), fetch: async (uid: string) => {
      attempts.push(uid);
      throw new Error("Fixture DMs closed");
    } } } as unknown as Parameters<typeof runOnce>[0];
    await runOnce(client);
    await runOnce(client);
    assert.deepEqual(attempts, [third]);
    assert.equal(await getCookieBalance(guild, user), 46, "Muted host gets 2 plus signup count once");
    assert.equal(await getCookieBalance(guild, otherUser), -2, "Muted attendee earns one cookie");
    assert.equal(await getCookieBalance(guild, third), 1, "Closed DMs do not change the reward");
    assert.equal(await awardEventCookies(live, third), 0, "Duplicate claims do not pay again");
    const { hostedPage } = await import("../apps/web/src/lib/hosted-page");
    const scope = { guildId: guild, hostId: third };
    const page = (number: number, focus?: number) => hostedPage(scope, true, number, focus, website);
    assert.deepEqual(await page(1), { page: 1, total: 0, ids: [] });
    const past = await admin.event.create({ data: { ...data, ...scope, startTime: new Date(0) } });
    await admin.event.createMany({ data: Array.from({ length: 40 }, () =>
      ({ ...data, ...scope, startTime: new Date(Date.now() + 86400000) })) });
    const newestDraft = await admin.event.create({ data: { ...data, ...scope, published: false, createdAt: now, startTime: new Date(0) } });
    const olderDraft = await admin.event.create({ data: { ...data, ...scope, published: false, createdAt: new Date(0), startTime: new Date(Date.now() + 86400000) } });
    const a = await page(0), b = await page(2), c = await page(999);
    assert.equal(a.ids.length, 20);
    assert.equal(b.ids.length, 20);
    assert.equal(new Set([...a.ids, ...b.ids]).size, 40);
    assert.deepEqual(c, { page: 3, total: 41, ids: [past.id] });
    assert.deepEqual(await page(1, past.id), c);
    await admin.event.update({ where: { id: past.id }, data: { publishedAt: now } });
    assert.equal((await page(3, past.id)).ids[0], past.id);
    assert.equal((await page(1)).ids[0], past.id);
    assert.deepEqual((await hostedPage(scope, false, 1, undefined, website)).ids, [newestDraft.id, olderDraft.id]);
    await admin.event.delete({ where: { id: past.id } });
    assert.equal((await page(3)).page, 2);
  } finally {
    await admin.event.deleteMany({ where: { guildId: { in: [guild, otherGuild] } } });
    await admin.user.deleteMany({ where: { id: { in: [user, otherUser, "920000000000000003"] } } });
    await admin.cookiesUser.deleteMany({ where: { guildId: { in: [guild, otherGuild] } } });
    await admin.cookies.deleteMany({ where: { id: { in: [guild, otherGuild] } } });
    await bot.$disconnect(); await website.$disconnect(); await prisma.$disconnect(); await admin.$disconnect();
  }
});
