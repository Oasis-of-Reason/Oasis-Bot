import type { Guild } from "discord.js";
import { prisma } from "@oasis/database";
import { premiumCost } from "@oasis/shared";
import { giveRoleToUser } from "./discordHelpers";
import { oasisPremiumId } from "./generalConstants";

class PurchaseRejected extends Error {}

export async function purchasePremium(guild: Guild, buyer: string, recipientId: string, expectedExpiry?: number) {
	const guildId = guild.id;
	try {
		return await prisma.$transaction(async tx => {
			// Lock the buyer and check funds in the same write. A stale page cannot
			// charge twice because a successful purchase changes the expiry.
			const debit = await tx.cookiesUser.updateMany({
				where: {
					guildId, userId: buyer, cookies: { gte: premiumCost },
					...(expectedExpiry === undefined ? {} : { oasisPremiumExpiration: new Date(expectedExpiry) }),
				},
				data: { cookies: { decrement: premiumCost } },
			});
			const account = await tx.cookiesUser.findUnique({
				where: { guildId_userId: { guildId, userId: buyer } },
				select: { cookies: true, oasisPremiumExpiration: true },
			});
			if (!debit.count || !account) {
				const balance = account?.cookies ?? 0;
				throw new PurchaseRejected(balance < premiumCost
					? `You need ${premiumCost} cookies for Oasis Premium. You have ${balance}.`
					: "Your subscription changed. Refresh the page before extending it.");
			}
			const recipient = buyer === recipientId ? account : await tx.cookiesUser.upsert({
				where: { guildId_userId: { guildId, userId: recipientId } },
				create: { guildId, userId: recipientId, lastCookieAttempt: new Date(0), oasisPremiumExpiration: new Date(0) },
				update: { cookies: { increment: 0 } },
				select: { oasisPremiumExpiration: true },
			});
			const now = new Date();
			const wasExtended = recipient.oasisPremiumExpiration > now;
			const newExpiration = addMonths(wasExtended ? recipient.oasisPremiumExpiration : now, 1);
			await tx.cookiesUser.update({
				where: { guildId_userId: { guildId, userId: recipientId } },
				data: { oasisPremiumExpiration: newExpiration },
			});
			const status = await giveRoleToUser(guild, recipientId, oasisPremiumId);
			if (status !== "ok") {
				throw new PurchaseRejected("Discord couldn’t grant the Oasis Premium role. No cookies were spent.");
			}
			return { canBuy: true as const, newCookies: account.cookies, newExpiration, wasExtended, recipientId };
		}, { timeout: 12000 });
	} catch (error) {
		if (error instanceof PurchaseRejected) return { canBuy: false as const, error: error.message };
		throw error;
	}
}

// Safely add months while handling month-end edge cases
function addMonths(date: Date, months: number): Date {
	const d = new Date(date.getTime());
	const day = d.getDate();

	d.setMonth(d.getMonth() + months);

	// If we rolled over (e.g., Jan 31 -> Mar 3), snap to last day of previous month
	if (d.getDate() < day) {
		d.setDate(0);
	}

	return d;
}
