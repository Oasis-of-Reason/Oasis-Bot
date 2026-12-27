import "server-only";
import { ResponseBodyError } from "oauth4webapi";
import { prisma } from "@oasis/database";
import { getConfig } from "./config";
import { encrypt, decrypt, hashToken, sessionToken } from "./security";
import { fetchIdentity, refreshTokens, MembershipDenied, type Identity } from "./discord";

export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const RECHECK_MS = 5 * 60_000;
const rechecks = new Map<string, Promise<Identity>>();

export async function createSession(identity: Identity, tokens: { accessToken(): string; refreshToken(): string; accessTokenExpiresAt(): Date }) {
  const config = getConfig(); const token = sessionToken();
  const id = hashToken(token); const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
  await prisma.webSession.create({ data: {
    id, ...identity, guildId: config.guildId, expiresAt,
    accessToken: encrypt(tokens.accessToken(), config.key, id),
    refreshToken: encrypt(tokens.refreshToken(), config.key, id),
    accessTokenExpiresAt: tokens.accessTokenExpiresAt(), membershipCheckedAt: new Date(),
  } });
  // Opportunistic cleanup uses an indexed expiry field and stores no raw tokens.
  await prisma.webSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return { token, expiresAt };
}

export async function getSessionForToken(token: string | undefined): Promise<Identity | null> {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const config = getConfig(); const id = hashToken(token);
  const session = await prisma.webSession.findUnique({ where: { id } });
  if (!session) return null;
  if (session.guildId !== config.guildId || session.expiresAt.getTime() <= Date.now()) {
    await prisma.webSession.deleteMany({ where: { id } }); return null;
  }
  const existingCheck = rechecks.get(id);
  if (existingCheck) return existingCheck;
  // Recheck roles against current configuration too, not just a persisted label.
  if (Date.now() - session.membershipCheckedAt.getTime() < RECHECK_MS && session.accessTokenExpiresAt.getTime() > Date.now() + 30_000) {
    return { userId: session.userId, displayName: session.displayName, avatarUrl: session.avatarUrl, role: session.role as Identity["role"] };
  }
  const check = (async () => {
    let accessToken = decrypt(session.accessToken, config.key, id);
    if (session.accessTokenExpiresAt.getTime() <= Date.now() + 30_000) {
      const tokens = await refreshTokens(decrypt(session.refreshToken, config.key, id));
      accessToken = tokens.accessToken();
      await prisma.webSession.update({ where: { id }, data: {
        accessToken: encrypt(accessToken, config.key, id), accessTokenExpiresAt: tokens.accessTokenExpiresAt(),
        ...(tokens.hasRefreshToken() ? { refreshToken: encrypt(tokens.refreshToken(), config.key, id) } : {}),
      } });
    }
    const identity = await fetchIdentity(accessToken);
    if (identity.userId !== session.userId) throw new MembershipDenied("Session identity mismatch");
    await prisma.webSession.update({ where: { id }, data: { ...identity, membershipCheckedAt: new Date() } });
    return identity;
  })();
  rechecks.set(id, check);
  try { return await check; }
  catch (error) {
    if (error instanceof MembershipDenied || (error instanceof ResponseBodyError && error.error === "invalid_grant")) {
      await prisma.webSession.deleteMany({ where: { id } }); return null;
    }
    // Transient failures block access but do not destroy a valid session.
    throw error;
  } finally { rechecks.delete(id); }
}

