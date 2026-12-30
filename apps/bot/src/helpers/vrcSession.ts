import { prisma } from "@oasis/database";

export class VrcSessionError extends Error {}

// Never forward Prisma's message, query or metadata, which may contain the session.
export function sessionFailure(stage: "session lookup" | "session save", error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  const details = typeof code === "string" && /^P\d{4}$/.test(code) ? ` (${code})` : "";
  const hint = code === "P2000" ? " Value exceeds the database column limit."
    : code === "P1010" ? " Database access denied."
    : code === "P2021" || code === "P2022" ? " Database schema is missing a table or column."
    : "";
  return new VrcSessionError(`VRChat ${stage} failed${details}.${hint}`);
}

export async function saveVrcSession(id: string, cookie: string) {
  // Keep transient cookies during the challenge, but persist only VRChat authentication.
  const parts = cookie.split(/;\s*/).filter(part => /^(auth|twoFactorAuth)=.+/.test(part));
  if (!parts.some(part => part.startsWith("auth="))) {
    throw new VrcSessionError("VRChat session save failed. Missing authentication cookie.");
  }
  const vrcLoginToken = parts.join("; ");
  try {
    await prisma.guildConfig.upsert({
      where: { id }, create: { id, vrcLoginToken }, update: { vrcLoginToken }, select: { id: true },
    });
  } catch (error) {
    throw sessionFailure("session save", error);
  }
}
