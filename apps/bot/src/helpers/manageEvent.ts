import { publishVrcLocked } from "./vrcPublishing";
import { checkTitleCooldown, titleChange } from "./titleCooldown";
import { duplicateEvent, removeEvent } from "./eventCopies";
import type { Client, Guild, TextChannel } from "discord.js";
import { prisma } from "@oasis/database";
import { parseDraft } from "@oasis/shared";
import { fetchThread, fetchMsgInThread } from "./discordHelpers";
import { buildDraftEmbed, draftData, editButtons } from "./eventDraft";
import { addHostToEventThread, publishLocked, withEventLock } from "./publishEvent";
import { refreshPublishedCalender } from "./refreshPublishedCalender";
import { updateThreadTitle } from "./refreshEventMessages";

import { EventError, inviteCohosts, validateCohosts } from "./cohosts";

export async function manageEvent(client: Client, guild: Guild, hostId: string, id: number,
  action: string, form: FormData, channel: TextChannel, canDelete: boolean, poster?: { attachment: Buffer; name: string }) {
  return withEventLock(id, async () => {
    const where = { id, hostId, guildId: guild.id };
    const event = await prisma.event.findFirst({ where, include: { cohosts: { select: { userId: true } } } });
    if (!event) throw new EventError(404, "Event not found.");
    const conflict = () => new EventError(409, "This event changed. Refresh My Events and review the latest version.");
    if (event.updatedAt.toISOString() !== form.get("version")) throw conflict();
    if (action === "vrchat") {
      const result = await publishVrcLocked(guild, event);
      const thread = await fetchThread(guild, event.draftThreadId).catch(() => null);
      const message = thread && await fetchMsgInThread(thread, event.draftThreadMessageId).catch(() => null);
      if (message) {
        const current = { ...event, ...result };
        await message.edit({ embeds: [buildDraftEmbed(draftData(current))] }).catch(() => null);
      }
      return { id, vrcUrl: result.link };
    }
    if (action === "delete") {
      if (!canDelete) throw new EventError(403, "Only moderators and admins can delete events.");
      if (form.get("confirmDelete") !== String(id)) throw new EventError(400, "Confirm the event you want to delete.");
      const deleted = await removeEvent(guild, event);
      if (!deleted) throw conflict();
      return deleted;
    }
    if (action === "duplicate") {
      const title = form.get("newTitle") ?? "";
      const raw = form.get("newStart") ?? "";
      if (typeof title !== "string" || title.length > 90 || typeof raw !== "string") throw new EventError(400, "Check the new title and start time.");
      const start = raw ? new Date(raw) : event.startTime;
      if (!Number.isFinite(+start) || (raw && (start.toISOString() !== raw || start.getUTCFullYear() < 1000 || start.getUTCFullYear() > 9999))) {
        throw new EventError(400, "Choose a valid start time.");
      }
      return duplicateEvent(channel, event, hostId, title.trim() || event.title, start);
    }
    if (action !== "publish" && action !== "edit") throw new EventError(400, "Unknown action.");
    const publishing = action === "publish";
    if (publishing && event.published) throw conflict();
    if (publishing && +event.startTime <= Date.now()) throw new EventError(400, "Choose a future start time before publishing.");
    const thread = await fetchThread(guild, event.draftThreadId);
    const message = thread && await fetchMsgInThread(thread, event.draftThreadMessageId);
    if (!event.published && (!thread || !message)) throw new EventError(409, "The Discord draft is missing. Check the drafting channel.");
    let updatedAt = event.updatedAt;
    if (!publishing) {
      let input;
      try { input = parseDraft(form, event.startTime.toISOString()); }
      catch { throw new EventError(400, "Check your event fields and start time."); }
      const renaming = input.title !== event.title;
      if (renaming) checkTitleCooldown(event.lastTitleChangeTime);
      const previous = event.cohosts.map(row => row.userId);
      const cohosts = await validateCohosts(guild, hostId, form, previous);
      const added = cohosts.filter(id => !previous.includes(id));
      const removed = previous.filter(id => !cohosts.includes(id));
      let imageUrl = event.imageUrl;
      if (poster) {
        if (!thread) throw new EventError(409, "The draft thread is needed to replace a poster.");
        const upload = await thread.send({ files: [poster] });
        const url = upload.attachments.first()?.url;
        if (!url) throw new EventError(502, "Poster upload failed.");
        imageUrl = url;
      }
      const current = await prisma.$transaction(async tx => {
        const title = titleChange(renaming);
        const saved = await tx.event.updateMany({
          where: { ...where, updatedAt, published: event.published, ...title.where },
          data: { ...input, ...title.data, imageUrl, platforms: JSON.stringify(input.platforms) },
        });
        if (!saved.count) throw conflict();
        if (removed.length) await tx.cohostsOnEvent.deleteMany({ where: { eventId: id, userId: { in: removed } } });
        if (added.length) await tx.cohostsOnEvent.createMany({ data: added.map(userId => ({ eventId: id, userId })) });
        return tx.event.findFirstOrThrow({ where });
      });
      updatedAt = current.updatedAt;
      await inviteCohosts(thread, added);
      if (event.published && added.length) await inviteCohosts(await fetchThread(guild, event.publishedThreadId), added);
      if (thread && current.title !== event.title) await updateThreadTitle(client, thread.id, current.title, id);
    }

    if (publishing || event.published) {
      try {
        await publishLocked(client, guild, id, { hostId, updatedAt });
      } catch (error) {
        if (publishing) throw error;
        throw new EventError(502, "Changes saved, but Discord could not be updated. Reopen the event and save again to retry.");
      }
      if (publishing) await addHostToEventThread(guild, id);
    }
    const current = await prisma.event.findFirstOrThrow({ where, include: { cohosts: true } });
    const sync = [];
    if (message) sync.push(message.edit({
      embeds: [buildDraftEmbed(draftData(current))], components: editButtons(message.id, current.published, current.cohosts.length > 0, current.type === "VRCHAT"),
    }));
    if (current.published) sync.push(refreshPublishedCalender(client, guild.id, publishing));
    const results = await Promise.allSettled(sync);
    if (results.some(result => result.status === "rejected")) {
      throw new EventError(502, (publishing ? "Published" : "Saved") + ", but part of the Discord update failed. Check My Events and Discord.");
    }
    return { id, threadId: current.publishedThreadId || current.draftThreadId };
  });
}
