import { eventPoster } from "./eventPoster";
import { ChannelType, type GuildMember } from "discord.js";
import { prisma } from "@oasis/database";
import { vrcEventLink, eventLink, parsePlatforms, isActiveEvent, type EventDetails } from "@oasis/shared";
import { EventError } from "./cohosts";
import { emojiMapRequirements } from "./generalConstants";
import { ensureUserReminderDefaults } from "./generalHelpers";
import { refreshEventMessages } from "./refreshEventMessages";
import { refreshPublishedCalender } from "./refreshPublishedCalender";

const unavailable = () => new EventError(404, "This event is no longer available.");

async function accessibleEvent(member: GuildMember, id: number, preview = false) {
  const event = await prisma.event.findFirst({
    where: { id, guildId: member.guild.id, published: !preview, ...(preview && { hostId: member.id }) },
    include: {
      signups: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      cohosts: { orderBy: { id: "asc" } },
    },
  });
  if (!event) throw unavailable();
  const source = preview ? {
    guildId: event.guildId, publishedThreadId: event.draftThreadId, publishedChannelId: event.draftChannelId,
    publishedThreadMessageId: event.draftThreadMessageId, publishedChannelMessageId: null, imageUrl: event.imageUrl,
  } : event;
  const thread = await visibleThread(member, source);
  return { event, thread, source };
}

export async function visibleThread(member: GuildMember, event: {
  guildId: string; publishedThreadId: string | null; publishedChannelId: string | null;
}) {
  if (!event.publishedThreadId) throw unavailable();
  const thread = await member.guild.channels.fetch(event.publishedThreadId);
  if (!thread || (thread.type !== ChannelType.PublicThread && thread.type !== ChannelType.PrivateThread)
    || thread.guildId !== event.guildId || thread.parentId !== event.publishedChannelId
    || !thread.permissionsFor(member)?.has("ViewChannel")) throw unavailable();
  if (thread.type === ChannelType.PrivateThread && !thread.permissionsFor(member)?.has("ManageThreads")
    && !await thread.members.fetch(member.id).catch(() => null)) throw unavailable();
  return thread;
}

export function memberNameLookup(guild: GuildMember["guild"]) {
  const names = new Map<string, Promise<string>>();
  async function resolve(userId: string) {
    const user = guild.members.cache.get(userId) ?? await guild.members.fetch(userId).catch(() => null);
    return user?.displayName || user?.nickname || guild.client.users.cache.get(userId)?.displayName || "Unknown member";
  }
  return (userId: string) => {
    const cached = names.get(userId);
    if (cached) return cached;
    const name = resolve(userId);
    names.set(userId, name);
    return name;
  };
}

export async function eventDetails(member: GuildMember, id: number, preview = false): Promise<EventDetails> {
  const { event, thread, source } = await accessibleEvent(member, id, preview);
  const guild = member.guild;
  const name = memberNameLookup(guild);
  const [host, cohosts, names] = await Promise.all([
    name(event.hostId), Promise.all(event.cohosts.map(c => name(c.userId))),
    Promise.all(event.signups.map(s => name(s.userId))),
  ]);
  const capacity = event.capacityCap;
  const limit = capacity || names.length;
  return {
    id, title: event.title, type: event.type, subtype: event.subtype, activity: event.activity,
    description: event.description, scope: event.scope, platforms: parsePlatforms(event.platforms),
    requirements: emojiMapRequirements[event.requirements?.toLowerCase() ?? ""]?.label ?? event.requirements,
    community: event.community, communityLink: event.communityLink, imageUrl: await eventPoster(thread, source),
    startTime: event.startTime.toISOString(), lengthMinutes: event.lengthMinutes,
    publishedAt: event.publishedAt?.toISOString() ?? null, url: eventLink(guild.id, source), vrcUrl: preview ? null : vrcEventLink(event),
    host, cohosts, capacity, signupCount: names.length,
    attendees: names.slice(0, limit), waiting: names.slice(limit),
    hosting: member.id === event.hostId || event.cohosts.some(c => c.userId === member.id),
    position: event.signups.findIndex(s => s.userId === member.id) + 1 || null,
  };
}

// Serialize Discord and web changes through the same bot, including message edits.
const pending = new Map<number, Promise<unknown>>();
export async function changeAttendance(member: GuildMember, id: number, join: boolean) {
  const previous = pending.get(id);
  const task = (async () => {
    await previous?.catch(() => undefined);
    const { event, thread } = await accessibleEvent(member, id);
    if (!isActiveEvent(event)) throw unavailable();
    const userId = member.id;
    if (event.hostId === userId || event.cohosts.some(c => c.userId === userId)) {
      throw new EventError(409, "You’re hosting this event and don’t need to sign up.");
    }
    const signedUp = event.signups.some(s => s.userId === userId);
    if (signedUp === join) return;
    if (join) await ensureUserReminderDefaults(userId);
    await prisma.$transaction(async tx => {
      // EventSignUps has no unique key on (eventId, userId).
      await tx.$queryRaw`SELECT id FROM Event WHERE id = ${id} FOR UPDATE`;
      const current = await tx.event.findFirst({
        where: { id, published: true, guildId: member.guild.id, publishedThreadId: thread.id,
          hostId: { not: userId }, cohosts: { none: { userId } } },
      });
      if (!current || !isActiveEvent(current)) throw unavailable();
      const where = { eventId: id, userId };
      if (!join) await tx.eventSignUps.deleteMany({ where });
      else if (!await tx.eventSignUps.findFirst({ where })) await tx.eventSignUps.create({ data: where });
    });
    const client = member.guild.client;
    const sync = await Promise.allSettled([
      join ? thread.members.add(userId) : thread.members.remove(userId),
      refreshPublishedCalender(client, event.guildId, false),
      refreshEventMessages(client, id),
    ]);
    if (sync.some(result => result.status === "rejected")) {
      console.warn("Attendance saved but Discord sync incomplete for event", id);
      return "Your change was saved, but Discord may not be fully updated.";
    }
  })();
  pending.set(id, task);
  try { return await task; }
  finally { if (pending.get(id) === task) pending.delete(id); }
}
