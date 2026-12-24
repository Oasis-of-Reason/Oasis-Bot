import {
	SlashCommandBuilder,
	MessageFlags,
} from "discord.js";
import { TrackedInteraction } from "../utils/interactionSystem";

import { cookieLeaderboard } from "../helpers/cookieLeaderboard";

module.exports = {
	data: new SlashCommandBuilder()
		.setName("cookie-leaderboard")
		.setDescription("View the top 10 cookie-havers in this server."),

	async execute(ix: TrackedInteraction) {
		if (!ix.interaction.guild) {
			await ix.reply({
				content: "❌ This command can only be used in a server.",
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		try {
			await ix.deferReply({ ephemeral: true });

			const top = await cookieLeaderboard(ix.interaction.guild);
			if (!top.length) {
				await ix.editReply("🍪 No cookies have been earned yet. Be the first!");
				return;
			}

			const medals = ["🥇", "🥈", "🥉"];
			const lines = top.map((u, i) => {
				const rank = i + 1;
				const label =
					u.name ??
					`<@${u.userId}>`; // mention fallback if name not cached/fetchable
				const prefix = medals[i] ?? `#${rank}`;
				return `> ${prefix}  ${label} — **${u.cookies}**`;
			});

			const content =
				`**🍪 Cookie Leaderboard — Top 10**\n` +
				lines.join("\n");

			await ix.editReply({ content });
		} catch (error) {
			console.error("Error fetching cookie leaderboard:", error);
			await ix.editReply("❌ Could not fetch the leaderboard. Please try again later.");
		}
	},
};
