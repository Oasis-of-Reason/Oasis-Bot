import {
	AnyThreadChannel,
	ChannelType,
	Client,
	Guild,
	Message,
} from "discord.js";
import { prisma } from "../utils/prisma";
import { buildEventEmbedWithLists } from "./buildEventEmbedWithLists";
import { getEventButtons } from "./getEventButtons";

export async function ensureEventThreadMessage(client: Client, eventId: number) {
	const event = await prisma.event.findUnique({
		where: { id: eventId },
		include: {
			signups: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
			cohosts: { orderBy: { createdAt: "asc" } },
			_count: { select: { signups: true, interested: true } },
		},
	});

	if (!event?.published || !event.publishedThreadId) return;

	const guild = client.guilds.cache.get(event.guildId)
		?? await client.guilds.fetch(event.guildId);
	const thread = await fetchThread(guild, event.publishedThreadId);
	if (!thread) {
		throw new Error(`Published thread ${event.publishedThreadId} not found for event ${eventId}`);
	}

	const wasArchived = thread.archived;
	if (wasArchived) {
		await thread.setArchived(false, "Update event sign-up message");
	}

	try {
		const embed = await buildEventEmbedWithLists(
			client,
			event,
			event.signups.map(signup => signup.userId),
			event.cohosts.map(cohost => cohost.userId),
		);
		const components = getEventButtons(event.id);
		let message = await fetchExistingEventMessage(thread, event.id, event.publishedThreadMessageId);

		if (message) {
			message = await message.edit({
				content: "",
				embeds: [embed],
				components,
			});
		} else {
			message = await thread.send({
				embeds: [embed],
				components,
			});
		}

		if (message.id !== event.publishedThreadMessageId) {
			await prisma.event.update({
				where: { id: event.id },
				data: { publishedThreadMessageId: message.id },
			});
		}
	} finally {
		if (wasArchived) {
			await thread.setArchived(true, "Restore archived event thread");
		}
	}

	await ensureChannelMessageButtons(client, event.publishedChannelId, event.publishedChannelMessageId, event.id);
}

export async function registerPublishedEventThreadMessages(client: Client) {
	const events = await prisma.event.findMany({
		where: {
			published: true,
			publishedThreadId: { not: null },
			startTime: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
		},
		select: { id: true },
		orderBy: { startTime: "asc" },
	});

	console.log(`Restoring sign-up messages for ${events.length} published event threads.`);
	for (const event of events) {
		try {
			await ensureEventThreadMessage(client, event.id);
		} catch (error) {
			console.error(`Failed to restore sign-up message for event ${event.id}:`, error);
		}
	}
}

async function fetchExistingEventMessage(
	thread: AnyThreadChannel,
	eventId: number,
	messageId: string | null,
): Promise<Message | null> {
	if (messageId) {
		const existing = thread.messages.cache.get(messageId)
			?? await thread.messages.fetch(messageId).catch(error => {
				if (getDiscordErrorCode(error) === 10008) return null;
				throw error;
			});
		if (existing) return existing;
	}

	const recentMessages = await thread.messages.fetch({ limit: 100 });
	return recentMessages.find(message =>
		message.components.some(row => {
			if (!("components" in row)) return false;
			return row.components.some(component =>
				"customId" in component &&
				typeof component.customId === "string" &&
				component.customId.startsWith(`ev:${eventId}:attend:`)
			);
		})
	) ?? null;
}

async function fetchThread(guild: Guild, threadId: string): Promise<AnyThreadChannel | null> {
	const channel = guild.channels.cache.get(threadId)
		?? await guild.channels.fetch(threadId).catch(error => {
			if (getDiscordErrorCode(error) === 10003) return null;
			throw error;
		});
	if (!channel || (channel.type !== ChannelType.PublicThread && channel.type !== ChannelType.PrivateThread)) {
		return null;
	}
	return channel;
}

async function ensureChannelMessageButtons(
	client: Client,
	channelId: string | null,
	messageId: string | null,
	eventId: number,
) {
	if (!channelId || !messageId) return;

	const channel = client.channels.cache.get(channelId)
		?? await client.channels.fetch(channelId).catch(error => {
			if (getDiscordErrorCode(error) === 10003) return null;
			throw error;
		});
	if (!channel || (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildAnnouncement)) {
		return;
	}

	const message = await channel.messages.fetch(messageId).catch(error => {
		if (getDiscordErrorCode(error) === 10008) return null;
		throw error;
	});
	if (message) {
		await message.edit({ components: getEventButtons(eventId) });
	}
}

function getDiscordErrorCode(error: unknown): number | undefined {
	if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
	return typeof error.code === "number" ? error.code : undefined;
}
