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
  const { prisma, getCalendarEvents, getCookieBalance } = await import("../packages/database/src");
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
    await admin.event.deleteMany({ where: { guildId: { in: [guild, otherGuild] } } });
    await admin.cookies.deleteMany({ where: { id: { in: [guild, otherGuild] } } });
    const first = await admin.event.create({ data });
    await admin.event.create({ data: { ...data, title: "Long ongoing", startTime: new Date("2026-12-12T11:00:00Z"), lengthMinutes: 300 } });
    await admin.event.create({ data: { ...data, title: "Finished", startTime: new Date("2026-12-12T11:00:00Z"), lengthMinutes: 240 } });
    await admin.event.create({ data: { ...data, title: "Private draft", published: false } });
    await admin.event.create({ data: { ...data, title: "Other guild", guildId: otherGuild } });
    await admin.eventSignUps.create({ data: { eventId: first.id, userId: user } });
    await admin.cookies.create({ data: { id: guild } }); await admin.cookies.create({ data: { id: otherGuild } });
    await admin.cookiesUser.createMany({ data: [
      { guildId: guild, userId: user, cookies: 42, lastCookieAttempt: now },
      { guildId: otherGuild, userId: user, cookies: 999, lastCookieAttempt: now },
      { guildId: guild, userId: otherUser, cookies: -3, lastCookieAttempt: now },
    ] });
    const events = await getCalendarEvents(guild, now);
    assert.deepEqual(events.map(event => event.title), ["Long ongoing", "Upcoming published"]);
    assert.equal(events.find(event => event.id === first.id)?.signupCount, 1);
    assert.ok(!("hostId" in events[0])); assert.ok(!("draftChannelId" in events[0]));
    assert.equal(await getCookieBalance(guild, user), 42);
    assert.equal(await getCookieBalance(otherGuild, user), 999);
    assert.equal(await getCookieBalance(guild, otherUser), -3);
    const before = await admin.cookiesUser.count();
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
  } finally {
    await admin.event.deleteMany({ where: { guildId: { in: [guild, otherGuild] } } });
    await admin.cookiesUser.deleteMany({ where: { guildId: { in: [guild, otherGuild] } } });
    await admin.cookies.deleteMany({ where: { id: { in: [guild, otherGuild] } } });
    await bot.$disconnect(); await website.$disconnect(); await prisma.$disconnect(); await admin.$disconnect();
  }
});
