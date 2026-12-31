import type { Guild, GuildMember } from "discord.js";
import type { Event } from "@prisma/client";
import { prisma } from "@oasis/database";
import { oasisGroupId, parsePlatforms, vrcEventLink } from "@oasis/shared";
import { EventError } from "./cohosts";
import { getStandardRolesOrganizer, userHasAllowedRole } from "./securityHelpers";
import { withEventLock } from "./publishEvent";
import { apiFailure, cleanPosters, preparePoster } from "./vrcPosters";
import { calendarClient, createOrUpdateGroupEvent, platformMap, subtypeMap, VrcEventDescription } from "./vrcHelpers";

type Overrides = { description?: string; notify?: boolean; imageId?: string };
const busy = new Set<string>();

async function connection(guildId: string) {
  const config = await prisma.guildConfig.findUnique({
    where: { id: guildId }, select: { vrcLoginToken: true, vrcGroupId: true },
  });
  const local = process.env.OASIS_LOCAL_TEST === "1";
  const groupId = local ? (process.env.VRC_TEST_GROUP_ID || config?.vrcGroupId)
    : config?.vrcGroupId || (process.env.OASIS_GUILD_ID === guildId ? oasisGroupId : null);
  if (!groupId || !/^grp_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(groupId) ||
      (local && groupId.toLowerCase() === oasisGroupId)) {
    throw new EventError(409, "Ask an admin to check the VRChat group configuration.");
  }
  if (!config?.vrcLoginToken) throw new EventError(409, "Ask an admin to sign in to VRChat in Bot Health.");
  return { http: calendarClient(config.vrcLoginToken), scope: { guildId, groupId } };
}

export async function sweepVrcPosters(guildId: string) {
  if (busy.has(guildId)) return;
  busy.add(guildId);
  try {
    const { http, scope } = await connection(guildId);
    await cleanPosters(http, scope);
  } catch (error) {
    if (!(error instanceof EventError)) console.warn("VRChat poster cleanup failed. Will retry next hour.");
  } finally { busy.delete(guildId); }
}

// Discord commands and buttons use the same event lock as the website.
export function publishFromDiscord(member: GuildMember, eventId: number, overrides: Overrides = {}) {
  return withEventLock(eventId, async () => {
    const event = await prisma.event.findFirst({ where: { id: eventId, guildId: member.guild.id } });
    if (!event) throw new EventError(404, "Event not found.");
    const organizer = userHasAllowedRole(member, getStandardRolesOrganizer());
    if (!organizer && (member.id !== event.hostId || overrides.notify !== undefined || overrides.imageId)) {
      throw new EventError(403, "Only the host or an organiser can publish. Image overrides and notifications require an organiser.");
    }
    return publishVrcLocked(member.guild, event, overrides);
  });
}

export async function publishVrcLocked(guild: Guild, event: Event, overrides: Overrides = {}) {
  if (event.guildId !== guild.id || !event.published || event.type !== "VRCHAT") {
    throw new EventError(400, "Publish a VRChat event on Discord first.");
  }
  if (+event.startTime <= Date.now()) throw new EventError(400, "Only upcoming events can be published to VRChat.");
  if (event.lastVrcUpdateTime && Date.now() - +event.lastVrcUpdateTime < 300000) {
    throw new EventError(429, "Allow five minutes between VRChat updates.");
  }
  if (event.title.length > 64) throw new EventError(400, "Shorten the event title to 64 characters for VRChat.");
  if (busy.has(guild.id)) throw new EventError(409, "Another VRChat update is in progress. Try again shortly.");
  busy.add(guild.id);
  try {
    const { http, scope } = await connection(guild.id);
    const { groupId } = scope;
    if (event.vrcCalenderEventId && (event.vrcGroupId !== groupId || !vrcEventLink(event))) {
      throw new EventError(409, "Check the linked VRChat event and group with an admin.");
    }
    const minutes = event.lengthMinutes || 60;
    const deleteAfter = new Date(+event.startTime + minutes * 60000);
    // Reclaim slots before uploading, even if the hourly sweep has not run yet.
    await cleanPosters(http, scope, 2);
    const poster = await preparePoster(http, guild, event, scope, deleteAfter, overrides.imageId);
    const platforms = parsePlatforms(event.platforms).map(name => platformMap[name.toLowerCase()]);
    const description = new VrcEventDescription(
      event.title, overrides.description || event.vrcDescription || event.description || event.title,
      subtypeMap[event.subtype.toLowerCase()], event.startTime.toISOString(), minutes, poster.fileId,
      platforms.length ? platforms : ["standalonewindows"], overrides.notify ?? event.vrcSendNotification ?? false, 15, 10,
    );
    const response = await createOrUpdateGroupEvent(http, groupId, description, event.vrcCalenderEventId || undefined)
      .catch(() => null);
    if (!response) throw new EventError(502, "Couldn’t confirm publication. Check the VRChat calendar before retrying.");
    if (response.status < 200 || response.status >= 300) {
      // A definite rejection leaves no calendar entry. Ambiguous failures keep their poster until the end.
      if (poster.uploaded && response.status >= 400 && response.status < 500 && response.status !== 408) {
        await prisma.vrcEventPoster.update({ where: { fileId: poster.fileId }, data: { deleteAfter: new Date() } });
        if (response.status !== 429) await cleanPosters(http, scope, 1);
      }
      throw apiFailure("calendar update", response.status);
    }
    const calendarId: unknown = response.data?.id ?? event.vrcCalenderEventId;
    const link = typeof calendarId === "string" && vrcEventLink({ vrcGroupId: groupId, vrcCalenderEventId: calendarId });
    if (!link || typeof calendarId !== "string" || (event.vrcCalenderEventId && calendarId !== event.vrcCalenderEventId)) {
      throw new EventError(502, "VRChat returned an unexpected event ID. Check the group calendar before retrying.");
    }
    let isDraft: unknown = response.data?.isDraft;
    if (typeof isDraft !== "boolean") {
      const check = await http.get(`/calendar/${groupId}/${calendarId}`).catch(() => null);
      if (check?.status === 200 && check.data?.id === calendarId) isDraft = check.data.isDraft;
    }
    // Keep the ID even on an unconfirmed publish so a retry updates the same entry.
    const data = { vrcCalenderEventId: calendarId, vrcGroupId: groupId, vrcImageId: poster.fileId };
    try {
      await prisma.$transaction(async tx => {
        await tx.event.update({ where: { id: event.id }, data: { ...data, lastVrcUpdateTime: isDraft === false ? new Date() : null } });
        const owned = { ...scope, eventId: event.id };
        await tx.vrcEventPoster.updateMany({ where: { ...owned, fileId: poster.fileId }, data: { deleteAfter } });
        if (isDraft === false && event.vrcImageId && event.vrcImageId !== poster.fileId) {
          await tx.vrcEventPoster.updateMany({ where: { ...owned, fileId: event.vrcImageId }, data: { deleteAfter: new Date() } });
        }
      });
    } catch {
      console.error("VRChat calendar link save failed", event.id, calendarId);
      throw new EventError(502, "VRChat returned an event but its link could not be saved. Contact an admin before retrying.");
    }
    if (isDraft !== false) {
      throw new EventError(502, isDraft === true
        ? "VRChat kept this event as a draft. Refresh My Events and use Update on VRChat to retry."
        : "Couldn’t verify publication. Check the VRChat calendar before retrying.");
    }
    // Only retire a replaced upload once the calendar and database both point at the new one.
    await cleanPosters(http, scope, 1).catch(() => console.warn("VRChat poster cleanup deferred to the hourly sweep."));
    return { ...data, link };
  } finally { busy.delete(guild.id); }
}
