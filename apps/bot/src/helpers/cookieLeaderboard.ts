import type { Guild } from "discord.js";
import { prisma } from "@oasis/database";

export async function cookieLeaderboard(guild: Guild) {
  const top = await prisma.cookiesUser.findMany({
    where: { guildId: guild.id },
    orderBy: [{ cookies: "desc" }, { userId: "asc" }],
    select: { userId: true, cookies: true },
    take: 10,
  });
  if (top.every(row => row.cookies === 0)) return [];
  const missing = top.map(row => row.userId).filter(id => !guild.members.cache.has(id));
  const fetched = missing.length
    ? await guild.members.fetch({ user: missing, time: 5000 }).catch(() => null)
    : null;
  return top.map(row => {
    const member = guild.members.cache.get(row.userId) ?? fetched?.get(row.userId);
    return { ...row, name: member?.displayName ?? member?.nickname ?? null };
  });
}
