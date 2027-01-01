import { randomInt } from "node:crypto";
import { prisma } from "@oasis/database";

// 45%, 25%, 20%, 5%, 5% for one through five cookies.
export function dailyReward(roll: number) {
  return roll < 45 ? 1 : roll < 70 ? 2 : roll < 90 ? 3 : roll < 95 ? 4 : 5;
}

export async function claimDailyCookies(guildId: string, userId: string, now = new Date(), db = prisma) {
  const day = now.toISOString().slice(0, 10);
  const date = new Date(day);
  const amount = dailyReward(randomInt(100));
  await db.cookies.createMany({ data: [{ id: guildId }], skipDuplicates: true });
  await db.cookiesUser.createMany({
    data: [{ guildId, userId, lastCookieAttempt: new Date(0) }], skipDuplicates: true,
  });
  // The date check and increment must be one write, including across bot replicas.
  const result = await db.cookiesUser.updateMany({
    where: { guildId, userId, OR: [{ lastLazuClaim: null }, { lastLazuClaim: { lt: date } }] },
    data: { lastLazuClaim: date, cookies: { increment: amount } },
  });
  return { day, amount: result.count ? amount : 0 };
}
