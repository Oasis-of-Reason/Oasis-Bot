import "server-only";
import { prisma } from "@oasis/database";
import { canHost, type CommunityRole } from "@oasis/shared";

export async function getEventStats(guildId: string, userId: string, role: CommunityRole, now = new Date(), db = prisma) {
  // UNION keeps one attendance per member/event across all three roles.
  const events = await db.$queryRaw<Array<{
    startTime: Date; duration: number | null; subtype: string; standing: bigint; hostId: string;
  }>>`
    WITH completed AS (
      SELECT id, hostId, startTime, lengthMinutes, subtype FROM Event
      WHERE guildId = ${guildId} AND published = TRUE
        AND TIMESTAMPADD(MINUTE, GREATEST(COALESCE(lengthMinutes, 0), 0), startTime) <= ${now}
    ), participation AS (
      SELECT id AS eventId, hostId AS userId FROM completed
      UNION SELECT s.eventId, s.userId FROM EventSignUps s JOIN completed e ON e.id = s.eventId
      UNION SELECT c.eventId, c.userId FROM CohostsOnEvent c JOIN completed e ON e.id = c.eventId
    ), standings AS (
      SELECT userId, RANK() OVER (ORDER BY COUNT(*) DESC) AS standing
      FROM participation GROUP BY userId
    )
    SELECT e.startTime, e.lengthMinutes AS duration, e.subtype, r.standing, e.hostId
    FROM participation p JOIN completed e ON e.id = p.eventId
    JOIN standings r ON r.userId = p.userId
    WHERE p.userId = ${userId} ORDER BY e.startTime DESC, e.id DESC
  `;
  const counts = new Map<string, number>();
  for (const event of events) counts.set(event.subtype, (counts.get(event.subtype) ?? 0) + 1);
  // Stable sorting breaks category ties by most recent participation.
  const stats = {
    attended: events.length,
    minutes: events.reduce((total, event) => total + Math.max(0, event.duration ?? 0), 0),
    attendanceRank: events.length ? Number(events[0].standing) : null,
    favourite: [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    // Only the browser knows which side of local midnight these starts fall on.
    starts: events.map(e => e.startTime.getTime()),
  };
  if (!canHost(role)) return { ...stats, hosting: null };

  // Returning guests count once per event for attendance and once overall for reach.
  const [host] = await db.$queryRaw<{ hosted: bigint; guests: bigint; uniqueGuests: bigint }[]>`
    SELECT COUNT(DISTINCT e.id) AS hosted, COUNT(DISTINCT e.id, s.userId) AS guests,
      COUNT(DISTINCT s.userId) AS uniqueGuests
    FROM Event e LEFT JOIN EventSignUps s ON s.eventId = e.id AND s.userId <> e.hostId
    WHERE e.guildId = ${guildId} AND e.published = TRUE AND e.hostId = ${userId}
      AND TIMESTAMPADD(MINUTE, GREATEST(COALESCE(e.lengthMinutes, 0), 0), e.startTime) <= ${now}
  `;
  return { ...stats, hosting: {
    minutes: events.reduce((sum, e) => sum + (e.hostId === userId ? Math.max(0, e.duration ?? 0) : 0), 0),
    hosted: Number(host.hosted), guests: Number(host.guests), uniqueGuests: Number(host.uniqueGuests),
  } };
}
