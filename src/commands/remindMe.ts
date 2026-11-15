import {
	ChatInputCommandInteraction,
	GuildMember,
	MessageFlags,
	SlashCommandBuilder,
} from "discord.js";
import * as chrono from "chrono-node";
import { TrackedInteraction } from "../utils/interactionSystem";
import { prisma } from "../utils/prisma";
import {
	getStandardRolesMod,
	userHasAllowedRole
} from "../helpers/securityHelpers";
import { toUnix } from "../helpers/generalHelpers";

const MAX_LISTED_REMINDERS = 10;
const MAX_REMINDER_MESSAGE_LENGTH = 500;
const MAX_REMINDERS_PER_USER = 20;

module.exports = {
	data: new SlashCommandBuilder()
		.setName("remind-me")
		.setDescription("Create and manage your personal bot reminders.")
		.addSubcommand(subcommand =>
			subcommand
				.setName("create")
				.setDescription("Create a reminder.")
				.addStringOption(option =>
					option
						.setName("message")
						.setDescription("What should the bot remind you about?")
						.setMaxLength(MAX_REMINDER_MESSAGE_LENGTH)
						.setRequired(true)
				)
				.addStringOption(option =>
					option
						.setName("datetime")
						.setDescription("When? Use bot-host local time or an ISO timestamp with timezone.")
						.setMaxLength(100)
						.setRequired(true)
				)
		)
		.addSubcommand(subcommand =>
			subcommand
				.setName("list")
				.setDescription("List your upcoming reminders.")
				.addBooleanOption(option =>
					option
						.setName("all")
						.setDescription("Admin power to list ALL reminders")
						.setRequired(false)
				)
		)
		.addSubcommand(subcommand =>
			subcommand
				.setName("edit")
				.setDescription("Edit a reminder you created.")
				.addIntegerOption(option =>
					option
						.setName("id")
						.setDescription("The reminder ID shown by /remind-me list.")
						.setMinValue(1)
						.setRequired(true)
				)
				.addStringOption(option =>
					option
						.setName("message")
						.setDescription("The updated reminder message.")
						.setMaxLength(MAX_REMINDER_MESSAGE_LENGTH)
						.setRequired(false)
				)
				.addStringOption(option =>
					option
						.setName("datetime")
						.setDescription("The updated date and time (bot-host local time or ISO with timezone).")
						.setMaxLength(100)
						.setRequired(false)
				)
		)
		.addSubcommand(subcommand =>
			subcommand
				.setName("delete")
				.setDescription("Delete a reminder you created.")
				.addIntegerOption(option =>
					option
						.setName("id")
						.setDescription("The reminder ID shown by /remind-me list.")
						.setMinValue(1)
						.setRequired(true)
				)
		),

	async execute(ix: TrackedInteraction) {
		const interaction = ix.interaction as ChatInputCommandInteraction;

		switch (interaction.options.getSubcommand()) {
			case "create":
				await createReminder(ix, interaction);
				return;
			case "list":
				await listReminders(ix, interaction);
				return;
			case "edit":
				await editReminder(ix, interaction);
				return;
			case "delete":
				await deleteReminder(ix, interaction);
				return;
		}
	},
};

async function createReminder(
	ix: TrackedInteraction,
	interaction: ChatInputCommandInteraction,
) {
	const message = interaction.options.getString("message", true).trim();
	const remindMeAtTime = parseFutureDate(
		interaction.options.getString("datetime", true),
	);

	const count = await prisma.userSelfReminder.count({
		where: {
			userId: interaction.user.id,
			remindMeAtTime: { gte: new Date() },
		},
	});

	if (count >= MAX_REMINDERS_PER_USER) {
		await ix.reply({
			content: "You already have the maximum number of active reminders.",
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	if (!message) {
		await ix.reply({
			content: "Please provide a reminder message.",
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	if (!remindMeAtTime) {
		await ix.reply({
			content: "Failed to parse date time. Try `tomorrow at 7pm` or `20th nov 8pm CEST`.",
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	const reminder = await prisma.userSelfReminder.create({
		data: {
			userId: interaction.user.id,
			message,
			remindMeAtTime,
			reminderSent: false,
			StartTimeReminderSent: false,
		},
	});

	await ix.reply({
		content: `**ID: ${reminder.id}** — ${message}\n<t:${toUnix(reminder.remindMeAtTime)}:F> (<t:${toUnix(reminder.remindMeAtTime)}:R>)`,
		flags: MessageFlags.Ephemeral,
	});
}

async function listReminders(
	ix: TrackedInteraction,
	interaction: ChatInputCommandInteraction,
) {
	const adminOverride = getStandardRolesMod().some(role => userHasAllowedRole(interaction.member as GuildMember, [role]));
	const reminders = await prisma.userSelfReminder.findMany({
		where: adminOverride && interaction.options.get("all")
			? { remindMeAtTime: { gte: new Date() }, }
			: {
				userId: interaction.user.id,
				remindMeAtTime: { gte: new Date() },
			},
		orderBy: { id: "asc" },
		take: MAX_LISTED_REMINDERS,
	});

	if (reminders.length === 0) {
		await ix.reply({
			content: "No upcoming reminders found. Create one with '/remind-me create'.",
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	const lines = reminders.map(reminder => {
		const message = reminder.message.length > 100
			? `${reminder.message.slice(0, 100)}...`
			: reminder.message;
		return `${adminOverride ? `<@${reminder.userId}>` : ""} **ID: ${reminder.id}** — ${message}\n<t:${toUnix(reminder.remindMeAtTime)}:F> (<t:${toUnix(reminder.remindMeAtTime)}:R>)\n---`;
	});
	await ix.reply({
		content: `Your upcoming reminders:\n\n${lines.join("\n\n")}${reminders.length === MAX_LISTED_REMINDERS ? "\n\nShowing the next 10 reminders." : ""}`,
		flags: MessageFlags.Ephemeral,
	});
}

async function editReminder(
	ix: TrackedInteraction,
	interaction: ChatInputCommandInteraction,
) {
	const id = interaction.options.getInteger("id", true);
	const message = interaction.options.getString("message");
	const datetime = interaction.options.getString("datetime");

	if (message === null && datetime === null) {
		await ix.reply({
			content: "Provide a new message, a new date/time, or both.",
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	const existing = await prisma.userSelfReminder.findFirst({
		where: { id, userId: interaction.user.id },
	});
	if (!existing) {
		await replyNotFound(ix);
		return;
	}

	const data: {
		message?: string;
		remindMeAtTime?: Date;
		reminderSent?: boolean;
		StartTimeReminderSent?: boolean;
	} = {};

	if (message !== null) {
		if (!message.trim()) {
			await ix.reply({
				content: "Please provide a non-empty reminder message.",
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		data.message = message.trim();
	}

	if (datetime !== null) {
		const remindMeAtTime = parseFutureDate(datetime);
		if (!remindMeAtTime) {
			await ix.reply({
				content: "I couldn't parse that as a future date and time. Try something like `tomorrow at 7pm` or `20th nov 8pm CEST`.",
				flags: MessageFlags.Ephemeral,
			});
			return;
		}
		data.remindMeAtTime = remindMeAtTime;
		data.reminderSent = false;
		data.StartTimeReminderSent = false;
	}

	const updated = await prisma.userSelfReminder.update({
		where: { id },
		data,
	});

	await ix.reply({
		content: `Reminder **ID: ${updated.id}** : \n${updated.message} \nDated for <t:${toUnix(updated.remindMeAtTime)}:F>.`,
		flags: MessageFlags.Ephemeral,
	});
}

async function deleteReminder(
	ix: TrackedInteraction,
	interaction: ChatInputCommandInteraction,
) {
	const adminOverride = getStandardRolesMod().some(role => userHasAllowedRole(interaction.member as GuildMember, [role]));

	const id = interaction.options.getInteger("id", true);

	const existing = await prisma.userSelfReminder.findUnique({
		where: { id },
	});
	if (!existing) {
		await replyNotFound(ix);
		return;
	}
	if (existing.userId !== interaction.user.id && !adminOverride) {
		await ix.reply({
			content: "You don't have permission to delete this reminder.",
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	await prisma.userSelfReminder.delete({
		where: { id },
	});

	await ix.reply({
		content: `Reminder **ID: ${id}** deleted.`,
		flags: MessageFlags.Ephemeral,
	});
}

async function replyNotFound(ix: TrackedInteraction) {
	await ix.reply({
		content: "Reminder not found. Use `/remind-me list` to see your upcoming reminders.",
		flags: MessageFlags.Ephemeral,
	});
}

function parseFutureDate(input: string): Date | null {
	const parsed = chrono.parseDate(input, new Date(), { forwardDate: true })
		?? new Date(input);

	if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
		return null;
	}
	return parsed;
}