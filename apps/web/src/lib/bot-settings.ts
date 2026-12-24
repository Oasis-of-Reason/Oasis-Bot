import "server-only";
import { prisma } from "@oasis/database";
import { defaults, type Preferences } from "./preferences";

const select = { reminderNotifications: true, reminderMinutesBefore: true, eventStartingNotifications: true };

export async function readSettings(id: string) {
  return await prisma.user.findUnique({ where: { id }, select }) ?? defaults;
}

export function saveSettings(id: string, changes: Partial<Preferences>) {
  return prisma.user.upsert({ where: { id }, create: { id, ...changes }, update: changes, select });
}
