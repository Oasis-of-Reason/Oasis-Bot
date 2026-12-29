// src/commands/cookiePremium.ts
import {
	SlashCommandBuilder,
	ChatInputCommandInteraction,
	MessageFlags,
} from "discord.js";
import { premiumCost as COST } from "@oasis/shared";
import { purchasePremium } from "../helpers/premium";
import type { TrackedInteraction } from "../utils/interactionSystem";

export const data = new SlashCommandBuilder()
	.setName("cookie-oasis-premium")
	.setDescription(`Spend ${COST} cookies to buy or extend Oasis Premium by 1 month.`)
	.addUserOption(o =>
		o
			.setName("gift_recipient")
			.setDescription("Target of gift for one month of Oasis Premium")
			.setRequired(false)
	);

export async function execute(ix: TrackedInteraction) {
	const interaction = ix.interaction as ChatInputCommandInteraction;
	if (!interaction.guild || !ix.guildId) {
		return ix.reply({
			content: "❌ This command can only be used in a server.",
			flags: MessageFlags.Ephemeral,
		});
	}

	const purchaserId = interaction.user.id;
	const targetUser = interaction.options.getUser("gift_recipient", false);
	const recipientId = targetUser?.id ?? purchaserId;

	let result;
	try {
		result = await purchasePremium(interaction.guild, purchaserId, recipientId);
	} catch {
		return ix.reply({ content: "Couldn’t confirm Oasis Premium. Check your balance before retrying.", flags: MessageFlags.Ephemeral });
	}
	if (!result.canBuy) {
		return ix.reply({ content: result.error, flags: MessageFlags.Ephemeral });
	}

	const expiresTs = Math.floor(result.newExpiration.getTime() / 1000); // for Discord timestamp
	const modeText = result.wasExtended
		? "1 additional month of Oasis Premium"
		: "an Oasis Premium Subscription for 1 month";

	const isGift = !!targetUser?.id;
	const recipientMention = `<@${result.recipientId}>`;

	return ix.reply({
		content:
			isGift
				? `✅ Congratulations ${recipientMention}! <@${ix.interaction.user.id}> has bought you **${modeText}**!\n` +
				`> New expiration: <t:${expiresTs}:f> (<t:${expiresTs}:R>)`
				: `✅ You have bought **${modeText}** for yourself!\n` +
				`> New expiration: <t:${expiresTs}:f> (<t:${expiresTs}:R>)\n` +
				`> Cookies remaining: **${result.newCookies}** 🍪`,
	});
}
