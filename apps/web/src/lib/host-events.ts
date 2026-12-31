import "server-only";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@oasis/database";
import { vrcEventLink, canHost, parsePlatforms } from "@oasis/shared";
import { requireSession } from "./session";
import { getConfig } from "./config";
import { hostedPage } from "./hosted-page";

export async function hostScope() {
  const user = await requireSession();
  if (!canHost(user.role)) redirect("/dashboard");
  return { hostId: user.userId, guildId: getConfig().guildId };
}

export async function getHostedEvents(published: boolean, requested: number, focusId?: number) {
  const scope = await hostScope();
  const where = { ...scope, published };
  const [{ page, ids, total }, otherCount] = await Promise.all([
    hostedPage(scope, published, requested, focusId),
    prisma.event.count({ where: { ...scope, published: !published } }),
  ]);
  const rows = await prisma.event.findMany({
    where: { ...where, id: { in: ids } }, take: ids.length,
    select: { id: true, title: true, type: true, subtype: true, startTime: true, lengthMinutes: true,
      published: true, updatedAt: true, vrcGroupId: true, vrcCalenderEventId: true, draftThreadId: true, publishedThreadId: true, capacityCap: true,
      _count: { select: { signups: true } } },
  });
  const events = rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map(row => {
    const thread = row.published ? row.publishedThreadId : row.draftThreadId;
    return { id: row.id, title: row.title, type: row.type, subtype: row.subtype,
      startTime: row.startTime.toISOString(), lengthMinutes: row.lengthMinutes,
      version: row.updatedAt.toISOString(), published: row.published,
      capacity: row.capacityCap, signups: row._count.signups,
      vrcUrl: vrcEventLink(row),
      url: thread ? "https://discord.com/channels/" + where.guildId + "/" + thread : null };
  });
  return { events, page, published, total, otherCount };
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
  return { ...row, platforms: parsePlatforms(row.platforms), startTime: row.startTime.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
