import { MessageFlags, SlashCommandBuilder } from "discord.js";
import type { TrackedInteraction } from "../utils/interactionSystem";

export const data = new SlashCommandBuilder()
	.setName("site")
	.setDescription("Get a private link to the Virtual Oasis website.");

export async function execute(ix: TrackedInteraction) {
	await ix.reply({
		content: "https://community.virtual-oasis.co.uk",
		flags: MessageFlags.Ephemeral | MessageFlags.SuppressEmbeds,
	});
}
