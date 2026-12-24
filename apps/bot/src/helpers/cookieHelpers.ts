import { prisma } from "../utils/prisma";

// The unique START row marks event processing, whether or not a DM is requested.
export async function awardEventCookies(
  event: { id: number; guildId: string; hostId: string; signups: readonly unknown[] },
  userId: string,
) {
  const { guildId } = event;
  const amount = userId === event.hostId ? 2 + event.signups.length : 1;
  return prisma.$transaction(async tx => {
    await tx.user.upsert({ where: { id: userId }, create: { id: userId }, update: {} });
    const claimed = await tx.userEventReminder.createMany({
      data: [{ userId, eventId: event.id, notificationType: "START" }],
      skipDuplicates: true,
    });
    if (!claimed.count) return 0;
    await tx.cookies.upsert({ where: { id: guildId }, create: { id: guildId }, update: {} });
    await tx.cookiesUser.upsert({
      where: { guildId_userId: { guildId, userId } },
      update: { cookies: { increment: amount } },
      create: { guildId, userId, cookies: amount, lastCookieAttempt: new Date(0) },
    });
    return amount;
  });
}

export async function incrementCookieRage(guildId: string): Promise<number> {
  const updated = await prisma.cookies.upsert({
    where: { id: guildId },
    update: {
      CookieRageCounter: { increment: 1 },
    },
    create: {
      id: guildId,
      CookieRageCounter: 1,
    },
    select: {
      CookieRageCounter: true,
    },
  });

  return updated.CookieRageCounter;
}