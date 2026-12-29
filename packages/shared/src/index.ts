export const ROLE_NAMES = ["Member", "Event Host", "Community Guide", "Moderator", "Admin"] as const;
export type CommunityRole = typeof ROLE_NAMES[number];
export type RoleIds = Record<CommunityRole, string>;

export function highestRole(memberRoleIds: readonly string[], roles: RoleIds): CommunityRole | null {
  for (const role of [...ROLE_NAMES].reverse()) {
    if (roles[role] && memberRoleIds.includes(roles[role])) return role;
  }
  return null;
}

export interface EventTime { startTime: Date | string; lengthMinutes: number | null }
export function isEventOngoing(event: EventTime, now = new Date()): boolean {
  const start = new Date(event.startTime).getTime();
  const duration = event.lengthMinutes ?? 0;
  return Number.isFinite(start) && duration > 0 && now.getTime() >= start && now.getTime() < start + duration * 60_000;
}
export function isActiveEvent(event: EventTime, now = new Date()): boolean {
  return new Date(event.startTime).getTime() >= now.getTime() || isEventOngoing(event, now);
}

export function eventLink(guildId: string, event: { publishedThreadId: string | null; publishedChannelId: string | null; publishedChannelMessageId: string | null }): string | null {
  const snowflake = /^\d{17,20}$/;
  if (!snowflake.test(guildId)) return null;
  if (event.publishedThreadId && snowflake.test(event.publishedThreadId)) return `https://discord.com/channels/${guildId}/${event.publishedThreadId}`;
  if (event.publishedChannelId && event.publishedChannelMessageId && snowflake.test(event.publishedChannelId) && snowflake.test(event.publishedChannelMessageId)) {
    return `https://discord.com/channels/${guildId}/${event.publishedChannelId}/${event.publishedChannelMessageId}`;
  }
  return null;
}

export const vrPlatforms = ["PCVR", "Android"] as const;

export function parsePlatforms(value: string | null) {
  if (!value) return [];
  let raw: unknown = value;
  try { raw = JSON.parse(value); } catch { /* Older events used plain text. */ }
  const items = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,;/|]+/) : [];
  const names = new Set(items.filter(item => typeof item === "string").map(item => item.trim().toLowerCase()));
  return vrPlatforms.filter(name => names.has(name.toLowerCase()));
}

export interface CalendarEvent {
  platforms?: string[];
  requirements?: string | null;
  participation?: "host" | "cohost" | "signup";
  id: number; title: string; type: string; subtype: string; activity: string | null;
  startTime: string; lengthMinutes: number | null; signupCount: number; capacity: number;
  publishedAt: string | null; url: string | null;
}

export function dayKey(date: Date | string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(date));
  const get = (key: string) => parts.find(part => part.type === key)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export * from "./draft";

export function canHost(role: CommunityRole) {
  return ROLE_NAMES.indexOf(role) >= ROLE_NAMES.indexOf("Event Host");
}

export function canDeleteEvent(role: CommunityRole) {
  return role === "Moderator" || role === "Admin";
}

export interface EventDetails extends CalendarEvent {
  host: string;
  cohosts: string[];
  attendees: string[];
  waiting: string[];
  position: number | null;
  hosting: boolean;
  description: string | null;
  platforms: string[];
  requirements: string | null;
  scope: string | null;
  community: string | null;
  communityLink: string | null;
  imageUrl: string | null;
  warning?: string;
}

export const eventFilters = ["All events", "Discord", "VRChat", "Cinema"] as const;
export type EventFilter = typeof eventFilters[number];
export const eventsPerPage = 20;
export interface BrowseEvent extends CalendarEvent {
  host: string | null;
  description: string | null;
  imageUrl: string | null;
  accessible: boolean;
}
export interface EventPage {
  events: BrowseEvent[];
  total: number;
  page: number;
  updatedAt: string;
}

export const premiumCost = 50;
