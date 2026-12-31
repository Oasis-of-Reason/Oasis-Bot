import { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import { publishFromDiscord } from "../helpers/vrcPublishing";
import { EventError } from "../helpers/cohosts";
import { TrackedInteraction } from "../utils/interactionSystem";

module.exports = {
	data: new SlashCommandBuilder()
		.setName("vrc-create-event")
		.setDescription("Create or update a VRChat group calendar event from a stored Event.")
		.addIntegerOption(o =>
			o
				.setName("event_id")
				.setDescription("Internal event ID")
				.setRequired(true)
		)
		.addStringOption(o =>
			o
				.setName("short_desc")
				.setDescription("Short desc max 1000 char").setMaxLength(1000)
				.setRequired(false)
		)
		.addBooleanOption(o =>
			o
				.setName("send_creation_notification")
				.setDescription("Whether to notify group")
				.setRequired(false)
		)
		.addStringOption(o =>
			o
				.setName("image_id")
				.setDescription("Optional permanent image ID. Defaults to the event poster.")
				.setRequired(false)
		),

	async execute(ix: TrackedInteraction) {

		if (!ix.interaction.guild) {
			await ix.reply("❌ This command can only be used in a server.");
			return;
		}

		const interaction = ix.interaction as ChatInputCommandInteraction;
		await ix.deferReply({ ephemeral: true });
		try {
			const member = await interaction.guild!.members.fetch(interaction.user.id);
			const result = await publishFromDiscord(member, interaction.options.getInteger("event_id", true), {
				description: interaction.options.getString("short_desc") ?? undefined,
				notify: interaction.options.getBoolean("send_creation_notification") ?? undefined,
				imageId: interaction.options.getString("image_id") ?? undefined,
			});
			await ix.editReply("Published to VRChat: " + result.link);
		} catch (error) {
			await ix.editReply(error instanceof EventError ? error.message : "Check the VRChat calendar before retrying.");
		}
	},
};
