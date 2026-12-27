import { ComponentType, type TextChannel } from "discord.js";
import { prisma } from "@oasis/database";
import type { DraftInput } from "@oasis/shared";
import { buildDraftEmbed, editButtons, handleDraftButton } from "./eventDraft";
import { updateThreadTitle } from "./refreshEventMessages";
import { inviteCohosts } from "./cohosts";
import { track } from "../utils/interactionSystem";

const defaultPoster = "https://cdn.discordapp.com/attachments/1414942384273227806/1442982567853949133/VRChat_2025-11-22_21-19-54.942_2160x3840.png?";

export async function createDraft(channel: TextChannel, hostId: string, input: DraftInput,
  poster?: string | { attachment: Buffer; name: string },
  copied?: Pick<import("@prisma/client").Event, "capacityBase" | "community" | "communityLink" | "rolePings" | "lastTitleChangeTime">,
  cohostIds: string[] = []) {
  const thread = await channel.threads.create({ name: "Draft: " + input.title, autoArchiveDuration: 1440 });
  let eventId: number | undefined;
  try {
    let imageUrl = defaultPoster;
    if (typeof poster === "string") imageUrl = poster;
    else if (poster) {
      const uploaded = await thread.send({ files: [poster] });
      const url = uploaded.attachments.first()?.url;
      if (!url) throw Error("Poster upload failed");
      imageUrl = url;
    }
    const data = {
      ...input, platforms: JSON.stringify(input.platforms), hostId, imageUrl,
      guildId: channel.guildId, draftChannelId: channel.id, draftThreadId: thread.id,
      published: false, capacityBase: 0, ...copied, vrcCalenderEventId: "", vrcSendNotification: false,
      vrcDescription: "", vrcImageId: "", vrcGroupId: "",
    };
    const created = await prisma.event.create({ data: { ...data,
      cohosts: { create: cohostIds.map(userId => ({ userId })) },
    } });
    eventId = created.id;
    const event = { ...data, id: eventId, cohosts: cohostIds.join(", ") };
    await updateThreadTitle(channel.client, thread.id, event.title, event.id);
    const sent = await thread.send({
      embeds: [buildDraftEmbed(event)], components: editButtons(thread.id, false, cohostIds.length > 0),
      allowedMentions: { parse: [] },
    });
    await prisma.event.update({ where: { id: eventId }, data: { draftThreadMessageId: sent.id } });
    const collector = sent.createMessageComponentCollector({ componentType: ComponentType.Button, time: 0 });
    collector.on("collect", i => handleDraftButton(track(i, "From Create Event", event.id + " " + event.title + " By: " + hostId), event, sent));
    await thread.members.add(hostId).catch(() => console.warn("Could not add host to draft", event.id));
    await inviteCohosts(thread, cohostIds);
    return { id: event.id, threadId: thread.id };
  } catch (error) {
    if (eventId) await prisma.event.deleteMany({ where: { id: eventId, published: false } }).catch(() => console.error("Draft cleanup failed", eventId));
    await thread.delete("Incomplete event draft").catch(() => console.error("Thread cleanup failed", thread.id));
    throw error;
  }
}
