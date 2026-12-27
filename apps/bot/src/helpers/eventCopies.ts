import type { Guild, TextChannel } from "discord.js";
import type { Event } from "@prisma/client";
import { prisma } from "@oasis/database";
import { createDraft } from "./createDraft";
import { refreshPublishedCalender } from "./refreshPublishedCalender";

export function duplicateEvent(channel: TextChannel, source: Event, hostId: string, title: string, startTime: Date) {
  if (source.guildId !== channel.guildId) throw Error("Wrong draft channel");
  let platforms: string[] = [];
  if (source.type === "VRCHAT" && source.platforms) {
    try {
      const values = JSON.parse(source.platforms);
      if (Array.isArray(values)) platforms = values;
    } catch { /* Legacy events can have an empty platform list. */ }
  }
  return createDraft(channel, hostId, {
    title, startTime, type: source.type, subtype: source.subtype,
    activity: source.activity ?? "", description: source.description ?? "",
    lengthMinutes: source.lengthMinutes ?? 0, capacityCap: source.capacityCap,
    scope: source.scope ?? "", platforms, requirements: source.type === "VRCHAT" ? source.requirements ?? "" : "",
  }, source.imageUrl ?? "", {
    capacityBase: source.capacityBase, community: source.community, communityLink: source.communityLink,
    rolePings: source.rolePings, lastTitleChangeTime: new Date(),
  });
}

// Claim the exact version the host reviewed before touching any Discord content.
// Deleting a thread also removes its messages, including the draft and signup cards.
export async function removeEvent(guild: Guild, event: Event) {
  const removed = await prisma.event.deleteMany({ where: {
    id: event.id, hostId: event.hostId, guildId: guild.id, updatedAt: event.updatedAt, published: event.published,
  } });
  if (!removed.count) return null;
  const failures: string[] = [];
  async function cleanup(label: string, operation: () => Promise<void>) {
    try { await operation(); }
    catch (error) {
      const code = (error as { code?: number })?.code;
      if (code !== 10003 && code !== 10008) failures.push(label);
    }
  }
  async function deleteThread(id: string | null, parent: string | null, label: string) {
    if (!id) return;
    await cleanup(label, async () => {
      const thread = await guild.channels.fetch(id);
      if (!thread) return;
      if (!thread.isThread() || thread.guildId !== guild.id || thread.parentId !== parent) throw Error("Unexpected thread");
      await thread.delete("Deleted event #" + event.id);
    });
  }
  if (event.published) {
    const { publishedChannelId, publishedChannelMessageId } = event;
    if (publishedChannelId && publishedChannelMessageId) {
      await cleanup("announcement", async () => {
        const channel = await guild.channels.fetch(publishedChannelId);
        if (!channel) return;
        if (channel.guildId !== guild.id || !channel.isTextBased() || channel.isThread()) throw Error("Unexpected channel");
        await cleanup("replies", async () => {
          const recent = await channel.messages.fetch({ limit: 100 });
          for (const reply of recent.values()) {
            if (reply.reference?.messageId === publishedChannelMessageId) {
              await cleanup("replies", async () => { await reply.delete(); });
            }
          }
        });
        await channel.messages.delete(publishedChannelMessageId);
      });
    }
    await deleteThread(event.publishedThreadId, publishedChannelId, "published thread");
  }
  await deleteThread(event.draftThreadId, event.draftChannelId, "draft thread");
  if (event.published) await cleanup("calendar", () => refreshPublishedCalender(guild.client, guild.id, false));
  return { id: event.id, deleted: true, cleanupFailed: [...new Set(failures)] };
}
