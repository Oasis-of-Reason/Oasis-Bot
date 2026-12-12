import { PrismaClient, Prisma } from "@prisma/client";
import { eventLink, type CalendarEvent } from "@oasis/shared";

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

export async function getCalendarEvents(guildId: string, now = new Date()): Promise<CalendarEvent[]> {
  // Compare each event's end time in MySQL so long ongoing events are included.
  const rows = await prisma.$queryRaw<Array<{
    id: number; title: string; type: string; subtype: string; activity: string | null;
    startTime: Date; lengthMinutes: number | null; capacityCap: number;
    publishedAt: Date | null; publishedThreadId: string | null;
    publishedChannelId: string | null; publishedChannelMessageId: string | null;
    signupCount: bigint;
  }>>(Prisma.sql`
    SELECT e.id, e.title, e.type, e.subtype, e.activity, e.startTime,
      e.lengthMinutes, e.capacityCap, e.publishedAt, e.publishedThreadId,
      e.publishedChannelId, e.publishedChannelMessageId,
      (SELECT COUNT(*) FROM EventSignUps s WHERE s.eventId = e.id) AS signupCount
    FROM Event e
    WHERE ${activePredicate(guildId, now)}
    ORDER BY e.startTime ASC, e.id ASC
    LIMIT 500
  `);
  return rows.map(row => ({
    id: row.id, title: row.title, type: row.type, subtype: row.subtype, activity: row.activity,
    startTime: row.startTime.toISOString(), lengthMinutes: row.lengthMinutes,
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
