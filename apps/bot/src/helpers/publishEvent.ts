import {
	Client,
	Guild,
	ThreadAutoArchiveDuration,
	MessageFlags,
} from "discord.js";
import {
	getEventById,
	getPingString
} from "./generalHelpers";
import {
	fetchTextChannel,
	fetchThread,
	fetchMsgInChannel,
	fetchMsgInThread
} from "./discordHelpers";
import { prisma } from "../utils/prisma";
import { buildEventEmbedWithLists } from "./buildEventEmbedWithLists";
import { getEventButtons } from "./getEventButtons";
import { allowedPingRolesEvents } from "./generalConstants";
import { writeLog } from "./logger";
import { createOrUpdateGoogleEvent, formatCalendarEvents } from "../commands/googleCalendarBot";
import { ensureEventThreadMessage } from "./eventThreadMessage";


// Both Discord and the private web service use this bot process.
const activeEvents = new Set<number>();
export async function withEventLock<T>(id: number, work: () => Promise<T>) {
  if (activeEvents.has(id)) throw new Error("An event update is already in progress.");
  activeEvents.add(id);
  try { return await work(); } finally { activeEvents.delete(id); }
}

export async function publishEvent(client: Client, guild: Guild, eventId: number) {
  return withEventLock(eventId, () => publishLocked(client, guild, eventId));
}

export async function publishLocked(client: Client, guild: Guild, eventId: number, expected?: { hostId: string; updatedAt: Date }) {
	const guildConfig = await prisma.guildConfig.findUnique({ where: { id: guild.id } });
	const publishingEvent = await getEventById(eventId);

	if (!publishingEvent || publishingEvent.guildId !== guild.id || (expected && (expected.hostId !== publishingEvent.hostId || +expected.updatedAt !== +publishingEvent.updatedAt))) {
		console.error(`Could not find event to publish: ${eventId}`);
		throw new Error(`Could not find event to publish: ${eventId}`);
	}

	// Cohosts are already synced to database via syncCohostsToDatabase() when added/removed in draft
	// Always load latest signup/interest lists before rendering
	const { signupUserIds, cohostsUserIds } = await loadSignupUserIds(eventId);

	const defaultPublishingChannelId =
		(publishingEvent.subtype === "CINEMA"
			? guildConfig?.publishingMediaChannelId
			: (publishingEvent.type === "VRCHAT"
				? guildConfig?.publishingVRCChannelId
				: guildConfig?.publishingDiscordChannelId)) ?? "";

	const embed = await buildEventEmbedWithLists(client, publishingEvent, signupUserIds, cohostsUserIds);
	const components = getEventButtons(eventId);

	// If already published → edit existing messages (or recreate missing ones)
	if (publishingEvent.published) {
		const publishedChannel = await fetchTextChannel(client, publishingEvent.publishedChannelId);

		let channelMsgId = publishingEvent.publishedChannelMessageId ?? null;
		let threadId = publishingEvent.publishedThreadId ?? null;
		let threadMsgId = publishingEvent.publishedThreadMessageId ?? null;

		// Channel message
		if (!publishedChannel || publishedChannel.guildId !== guild.id) throw Error("Published channel unavailable");
		const existing = channelMsgId ? await publishedChannel.messages.fetch(channelMsgId).catch(error => {
			if (error?.code === 10008) return null;
			throw error;
		}) : null;
		if (existing) {
			await existing.edit({ embeds: [embed], components });
		} else {
			const sent = await publishedChannel.send({ embeds: [embed], components });
			channelMsgId = sent.id;
		}

		// Persist any recreated pointers
		if (
			channelMsgId !== publishingEvent.publishedChannelMessageId ||
			threadMsgId !== publishingEvent.publishedThreadMessageId ||
			threadId !== publishingEvent.publishedThreadId
		) {
			await prisma.event.update({
				where: { id: eventId },
				data: {
					published: true,
					...(publishingEvent.publishedChannelId ? { publishedChannelId: publishingEvent.publishedChannelId } : {}),
					...(threadId ? { publishedThreadId: threadId } : {}),
					...(channelMsgId ? { publishedChannelMessageId: channelMsgId } : {}),
					...(threadMsgId ? { publishedThreadMessageId: threadMsgId } : {}),
				},
			});
		}

		await ensureEventThreadMessage(client, eventId);
		return;
	}

	// First-time publish → send new messages
	const channel = await fetchTextChannel(client, defaultPublishingChannelId);
	if (!channel || channel.guildId !== guild.id) throw new Error(`Publish channel not found: ${defaultPublishingChannelId}`);
    const sentChannel = await channel.send({ content: "Pings: " + getPingString(publishingEvent.type, publishingEvent.subtype), embeds: [embed], flags: MessageFlags.SuppressNotifications, components, allowedMentions: { roles: allowedPingRolesEvents } });
    let thread: import("discord.js").AnyThreadChannel | undefined;
    try {
      thread = await channel.threads.create({
        name: (publishingEvent.subtype + ": " + publishingEvent.title).slice(0, 100),
        autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek,
      });
      const signup = await thread.send({ embeds: [embed], components, flags: MessageFlags.SuppressNotifications });
      await prisma.event.update({
        where: { id: eventId, guildId: guild.id, published: false, ...expected },
        data: {
          published: true, publishedAt: new Date(), publishedChannelId: channel.id,
          publishedThreadId: thread.id, publishedChannelMessageId: sentChannel.id,
          publishedThreadMessageId: signup.id,
        },
      });
    } catch (error) {
      await thread?.delete("Incomplete publication").catch(() => console.warn("Publication cleanup failed", eventId));
      await sentChannel.delete().catch(() => console.warn("Announcement cleanup failed", eventId));
      throw error;
    }
}

export async function addHostToEventThread(guild: Guild, eventId: number) {
	writeLog(`Adding host to event thread for event ${eventId}`);
	const event = await getEventById(eventId);
	if (event) {
		try {
			if (!event?.published || !event.publishedThreadId) return;
			const thread = await fetchThread(guild, event.publishedThreadId);
			if (!thread) return;

			const hostUserId = (await prisma.event.findUnique({
				where: { id: eventId },
				select: { hostId: true },
			}))?.hostId

			// Add host to thread
			if (hostUserId) {
				try {
					await thread.members.add(hostUserId);
				} catch (err) {
					console.warn(`Failed to add host to thread: ${err}`);
				}
			}
		} catch (error) {
			writeLog(`Error adding host to event thread: ${error}: ` + "error");
		}
		addCoHostsToEventThread(guild, eventId).catch(err => {
			writeLog(`Error adding co-hosts to event thread: ${err}: ` + "error");
		});
	}
}

export async function addCoHostsToEventThread(guild: Guild, eventId: number) {
	writeLog(`Adding co-hosts to event thread for event ${eventId}`);
	const event = await getEventById(eventId);
	if (event) {
		try {
			if (!event?.published || !event.publishedThreadId) return;
			const thread = await fetchThread(guild, event.publishedThreadId);
			if (!thread) return;

			const cohostIds = (await prisma.cohostsOnEvent.findMany({
				where: { eventId },
				select: { userId: true },
			})).map(c => c.userId);

			// Add co-hosts to thread
			for (const cohostId of cohostIds) {
				try {
					await thread.members.add(cohostId);
				} catch (err) {
					console.warn(`Failed to add co-host to thread: ${err}`);
				}
			}
		} catch (error) {
			writeLog(`Error adding co-hosts to event thread: ${error}: ` + "error");
		}
	}
}

async function syncCohostsToDatabase(eventId: number, cohostsString: string) {
	// Parse cohost IDs from comma-separated string
	const cohostIds = cohostsString
		.split(",")
		.map(id => id.trim())
		.filter(id => id.length > 0);

	// Update the event version as well so an open web editor cannot replace newer Discord changes.
	await prisma.event.update({
		where: { id: eventId },
		data: {
			updatedAt: new Date(),
			cohosts: { deleteMany: {}, create: cohostIds.map(userId => ({ userId })) },
		},
	});
}

export { syncCohostsToDatabase };

async function loadSignupUserIds(eventId: number) {

	const [signups, cohosts] = await Promise.all([
		prisma.eventSignUps.findMany({ where: { eventId }, select: { userId: true }, orderBy: { createdAt: "asc" } }).catch(() => [] as { userId: string }[]),
		prisma.cohostsOnEvent.findMany({ where: { eventId }, select: { userId: true }, orderBy: { createdAt: "asc" } }).catch(() => [] as { userId: string }[]),
	]);
	return {
		signupUserIds: signups.map(s => s.userId),
		cohostsUserIds: cohosts.map(s => s.userId),
	};
}