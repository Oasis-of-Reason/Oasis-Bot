import { eventPoster } from "./eventPoster";
import type { GuildMember } from "discord.js";
import { getActiveEventIds, prisma } from "@oasis/database";
import { vrcEventLink, eventLink, parsePlatforms, eventsPerPage, type BrowseEvent, type EventPage } from "@oasis/shared";
import { memberNameLookup, visibleThread } from "./attendance";

export async function browseEvents(member: GuildMember, requested: number, filter: string, upcoming = false): Promise<EventPage> {
  const guildId = member.guild.id;
  const where = {
    guildId, published: true,
    ...(upcoming ? { id: { in: await getActiveEventIds(guildId) } } : {}),
    ...(filter === "cinema" ? { subtype: "CINEMA" as const }
      : filter === "discord" ? { type: "DISCORD" as const }
      : filter === "vrchat" ? { type: "VRCHAT" as const } : {}),
  };
  const total = await prisma.event.count({ where });
  const page = Math.min(requested, Math.max(1, Math.ceil(total / eventsPerPage)));
  const rows = await prisma.event.findMany({
    where, orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * eventsPerPage, take: eventsPerPage,
    select: {
      id: true, guildId: true, hostId: true, title: true, type: true, subtype: true, activity: true, requirements: true, platforms: true,
      startTime: true, lengthMinutes: true, publishedAt: true, capacityCap: true,
      publishedChannelId: true, publishedChannelMessageId: true, publishedThreadId: true, publishedThreadMessageId: true,
      imageUrl: true, description: true, vrcGroupId: true, vrcCalenderEventId: true,
      cohosts: { where: { userId: member.id }, select: { id: true }, take: 1 },
      signups: { where: { userId: member.id }, select: { id: true }, take: 1 },
      _count: { select: { signups: true } },
    },
  });
  const name = memberNameLookup(member.guild);
  const events = await Promise.all(rows.map(async (row): Promise<BrowseEvent> => {
    // Calendar metadata remains available for archived or inaccessible threads.
    // Only include the extra details after checking the viewer's Discord access.
    const thread = await visibleThread(member, row).catch(() => null);
    const participation = row.hostId === member.id ? "host" : row.cohosts.length ? "cohost"
      : row.signups.length ? "signup" : undefined;
    return {
      id: row.id, title: row.title, type: row.type, subtype: row.subtype, activity: row.activity, requirements: row.requirements, platforms: parsePlatforms(row.platforms),
      startTime: row.startTime.toISOString(), lengthMinutes: row.lengthMinutes,
      publishedAt: row.publishedAt?.toISOString() ?? null, capacity: row.capacityCap,
      signupCount: row._count.signups, participation, accessible: !!thread,
      vrcUrl: thread ? vrcEventLink(row) : null,
      url: thread ? eventLink(guildId, row) : null,
      host: thread ? await name(row.hostId) : null,
      description: thread ? row.description : null,
      imageUrl: thread && row.imageUrl?.startsWith("https://cdn.discordapp.com/") ? await eventPoster(thread, row) : null,
    };
  }));
  return { events, total, page, updatedAt: new Date().toISOString() };
}
