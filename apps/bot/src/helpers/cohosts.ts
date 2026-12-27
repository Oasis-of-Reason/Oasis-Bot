import type { Guild, GuildMember, User, AnyThreadChannel } from "discord.js";
import { prisma } from "@oasis/database";
import { maxCohosts, type Cohost } from "@oasis/shared";

export class EventError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function profile(user: User, nickname?: string | null): Cohost {
  return { id: user.id, name: nickname || user.displayName || user.username, username: user.username };
}

async function byId(guild: Guild, id: string): Promise<Cohost | null> {
  const member = await guild.members.fetch(id).catch(() => null);
  if (member) return profile(member.user, member.nickname);
  // Discord's co-host command also accepts valid Discord IDs outside the guild.
  const user = await guild.client.users.fetch(id).catch(() => null);
  return user ? profile(user) : null;
}

export async function lookupCohosts(guild: Guild, hostId: string, form: FormData) {
  if (form.has("eventId")) {
    const id = Number(form.get("eventId"));
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new EventError(400, "Invalid event.");
    const event = await prisma.event.findFirst({
      where: { id, hostId, guildId: guild.id },
      select: { updatedAt: true, cohosts: { select: { userId: true }, orderBy: { id: "asc" } } },
    });
    if (!event) throw new EventError(404, "Event not found.");
    if (form.get("version") !== event.updatedAt.toISOString()) throw new EventError(409, "This event changed. Reload the page to see the latest version.");
    return Promise.all(event.cohosts.map(async ({ userId }) =>
      await byId(guild, userId) ?? { id: userId, name: userId, username: "" }));
  }
  const query = String(form.get("query") ?? "").trim().replace(/^<@!?(\d+)>$/, "$1").replace(/^@/, "").toLowerCase();
  if (!query || query.length > 100) throw new EventError(400, "Enter a Discord name or user ID.");
  if (/^\d{17,20}$/.test(query)) {
    const person = await byId(guild, query);
    return person ? [person] : [];
  }
  const members = new Map<string, GuildMember>();
  const matches = (member: GuildMember) => [member.nickname, member.user.displayName, member.user.username]
    .some(name => name?.toLowerCase().startsWith(query));
  for (const member of guild.members.cache.values()) if (matches(member)) members.set(member.id, member);
  if (guild.members.cache.size < guild.memberCount) {
    const results = await guild.members.search({ query, limit: 25 });
    for (const member of results.values()) members.set(member.id, member);
  }
  const exact = (person: Cohost) => [person.name, person.username].some(name => name.toLowerCase() === query);
  return [...members.values()].map(member => profile(member.user, member.nickname))
    .sort((a, b) => Number(exact(b)) - Number(exact(a))).slice(0, 10);
}

export async function validateCohosts(guild: Guild, hostId: string, form: FormData, previous: string[] = []) {
  if (!form.has("cohosts")) return previous;
  let ids: unknown;
  try { ids = JSON.parse(String(form.get("cohosts"))); } catch { ids = null; }
  if (!Array.isArray(ids) || ids.length > maxCohosts || ids.some(id => typeof id !== "string" || !/^\d{17,20}$/.test(id))) {
    throw new EventError(400, "Invalid co-host list. Check your selection and try again.");
  }
  if (ids.includes(hostId)) throw new EventError(400, "The host cannot also be a co-host.");
  if (new Set(ids).size !== ids.length) throw new EventError(400, "The same co-host was added twice.");
  const resolved = await Promise.all(ids.filter(id => !previous.includes(id)).map(id => byId(guild, id)));
  if (resolved.some(person => !person)) throw new EventError(400, "A co-host could not be verified. Check the Discord account and try again.");
  return ids as string[];
}

export async function inviteCohosts(thread: AnyThreadChannel | null, ids: string[]) {
  if (!thread) return;
  for (const id of ids) {
    await thread.members.add(id).catch(() => console.warn("Could not invite a co-host to thread", thread.id));
  }
}
