import "server-only";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@oasis/database";
import { canHost } from "@oasis/shared";
import { requireSession } from "./session";
import { getConfig } from "./config";

export async function hostScope() {
  const user = await requireSession();
  if (!canHost(user.role)) redirect("/dashboard");
  return { hostId: user.userId, guildId: getConfig().guildId };
}

export async function getHostedEvents() {
  const where = await hostScope();
  const rows = await prisma.event.findMany({
    where, orderBy: [{ startTime: "asc" }, { id: "asc" }],
    select: { id: true, title: true, type: true, subtype: true, startTime: true, lengthMinutes: true,
      published: true, updatedAt: true, draftThreadId: true, publishedThreadId: true, capacityCap: true,
      _count: { select: { signups: true } } },
  });
  return rows.map(row => {
    const thread = row.published ? row.publishedThreadId : row.draftThreadId;
    return { id: row.id, title: row.title, type: row.type, subtype: row.subtype,
      startTime: row.startTime.toISOString(), lengthMinutes: row.lengthMinutes,
      version: row.updatedAt.toISOString(), published: row.published,
      capacity: row.capacityCap, signups: row._count.signups,
      url: thread ? "https://discord.com/channels/" + where.guildId + "/" + thread : null };
  });
}

export async function getEditableEvent(id: number) {
  const scope = await hostScope();
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) notFound();
  const row = await prisma.event.findFirst({
    where: { ...scope, id },
    select: { id: true, title: true, type: true, subtype: true, activity: true, description: true,
      startTime: true, lengthMinutes: true, capacityCap: true, published: true, platforms: true,
      scope: true, requirements: true, updatedAt: true },
  });
  if (!row) notFound();
  let platforms: string[] = [];
  try {
    const values = JSON.parse(row.platforms || "[]");
    if (Array.isArray(values)) platforms = values;
  } catch { /* A legacy draft may not have a valid platform list. */ }
  return { ...row, platforms, startTime: row.startTime.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
