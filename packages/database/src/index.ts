import { PrismaClient, Prisma } from "@prisma/client";
import { eventLink, parsePlatforms, type CalendarEvent } from "@oasis/shared";

const globalDb = globalThis as unknown as { oasisPrisma?: PrismaClient };
export const prisma = globalDb.oasisPrisma ?? new PrismaClient({ log: ["error"] });
if (process.env.NODE_ENV !== "production") globalDb.oasisPrisma = prisma;

function activePredicate(guildId: string, now: Date, publishedOnly = true) {
  return Prisma.sql`e.guildId = ${guildId} ${publishedOnly ? Prisma.sql`AND e.published = true` : Prisma.empty}
    AND (e.startTime >= ${now} OR
      (e.lengthMinutes > 0 AND TIMESTAMPADD(MINUTE, e.lengthMinutes, e.startTime) > ${now}))`;
}

export async function getActiveEventIds(guildId: string, now = new Date(), publishedOnly = true): Promise<number[]> {
  const rows = await prisma.$queryRaw<Array<{ id: number }>>(Prisma.sql`
    SELECT e.id FROM Event e WHERE ${activePredicate(guildId, now, publishedOnly)}
    ORDER BY e.startTime ASC, e.id ASC
  `);
  return rows.map(row => row.id);
}

export async function getCalendarEvents(guildId: string, now = new Date(), participantId?: string, mineOnly = participantId !== undefined): Promise<CalendarEvent[]> {
  // Compare each event's end time in MySQL so long ongoing events are included.
  const rows = await prisma.$queryRaw<Array<{
    id: number; title: string; type: string; subtype: string; activity: string | null; requirements: string | null; platforms: string | null;
    startTime: Date; lengthMinutes: number | null; capacityCap: number;
    publishedAt: Date | null; publishedThreadId: string | null;
    publishedChannelId: string | null; publishedChannelMessageId: string | null;
    signupCount: bigint; participation?: CalendarEvent["participation"] | null;
  }>>(Prisma.sql`
    SELECT e.id, e.title, e.type, e.subtype, e.activity, e.requirements, e.platforms, e.startTime,
      e.lengthMinutes, e.capacityCap, e.publishedAt, e.publishedThreadId,
      e.publishedChannelId, e.publishedChannelMessageId,
      ${participantId === undefined ? Prisma.empty : Prisma.sql`CASE
        WHEN e.hostId = ${participantId} THEN 'host'
        WHEN EXISTS (SELECT 1 FROM CohostsOnEvent co WHERE co.eventId = e.id AND co.userId = ${participantId}) THEN 'cohost'
        WHEN EXISTS (SELECT 1 FROM EventSignUps mine WHERE mine.eventId = e.id AND mine.userId = ${participantId}) THEN 'signup'
      END AS participation,`}
      (SELECT COUNT(*) FROM EventSignUps s WHERE s.eventId = e.id) AS signupCount
    FROM Event e
    WHERE ${activePredicate(guildId, now)}
      ${mineOnly && participantId !== undefined ? Prisma.sql`HAVING participation IS NOT NULL` : Prisma.empty}
    ORDER BY e.startTime ASC, e.id ASC
    LIMIT 500
  `);
  return rows.map(row => ({
    id: row.id, title: row.title, type: row.type, subtype: row.subtype, activity: row.activity, requirements: row.requirements, platforms: parsePlatforms(row.platforms),
    startTime: row.startTime.toISOString(), lengthMinutes: row.lengthMinutes,
    ...(row.participation && { participation: row.participation }),
    signupCount: Number(row.signupCount), capacity: row.capacityCap,
    publishedAt: row.publishedAt?.toISOString() ?? null, url: eventLink(guildId, row),
  }));
}

export async function getCookieBalance(guildId: string, userId: string): Promise<number> {
  const record = await prisma.cookiesUser.findUnique({
    where: { guildId_userId: { guildId, userId } }, select: { cookies: true },
  });
  return record?.cookies ?? 0;
}

export async function getCookieStanding(guildId: string, userId: string) {
  // Match /cookie-leaderboard, including its ascending Discord ID tie-break.
  const [row] = await prisma.$queryRaw<Array<{ balance: number; ahead: bigint; lastLazuClaim: Date | null }>>(Prisma.sql`
    SELECT me.cookies AS balance, me.lastLazuClaim, (
      SELECT COUNT(*) FROM CookiesUser peer
      WHERE peer.guildId = me.guildId AND
        (peer.cookies > me.cookies OR (peer.cookies = me.cookies AND peer.userId < me.userId))
    ) AS ahead
    FROM CookiesUser me WHERE me.guildId = ${guildId} AND me.userId = ${userId}
  `);
  return { balance: row?.balance ?? 0, rank: row ? Number(row.ahead) + 1 : null,
    lastClaim: row?.lastLazuClaim?.toISOString().slice(0, 10) ?? null };
}
