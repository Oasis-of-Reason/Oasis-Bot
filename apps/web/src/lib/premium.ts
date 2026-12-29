import "server-only";
import { cache } from "react";
import { prisma } from "@oasis/database";
import { getConfig } from "./config";

export const premiumAccount = cache(async (userId: string) => {
  const account = await prisma.cookiesUser.findUnique({
    where: { guildId_userId: { guildId: getConfig().guildId, userId } },
    select: { cookies: true, oasisPremiumExpiration: true },
  });
  return { expires: account?.oasisPremiumExpiration.getTime() ?? 0, balance: account?.cookies ?? 0 };
});
