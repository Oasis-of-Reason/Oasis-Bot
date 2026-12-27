import { test } from "node:test";
import assert from "node:assert/strict";

const testUrl = process.env.OASIS_TEST_DATABASE_URL;
test("sessions expire, recheck membership, refresh tokens, fail closed and invalidate", { skip: !testUrl }, async context => {
  assert.equal(process.env.ALLOW_DISPOSABLE_DATABASE_TESTS, "1");
  const url = new URL(testUrl!); assert.equal(url.hostname, "127.0.0.1"); assert.notEqual(url.port, "3306");
  process.env.DATABASE_URL = testUrl;
  process.env.APP_URL = "https://community.example.com";
  process.env.DISCORD_CLIENT_ID = "100000000000000000";
  process.env.DISCORD_CLIENT_SECRET = "test-client-secret";
  process.env.OASIS_GUILD_ID = "940000000000000001";
  process.env.TOKEN_ENCRYPTION_KEY = "ab".repeat(32);
  for (const [index, name] of ["MEMBER", "EVENT_HOST", "COMMUNITY_GUIDE", "MODERATOR", "ADMIN"].entries()) process.env[`ROLE_${name}_ID`] = `30000000000000000${index}`;
  const { prisma } = await import("../packages/database/src");
  const { createSession, getSessionForToken } = await import("../apps/web/src/lib/session-store");
  const { hashToken, decrypt } = await import("../apps/web/src/lib/security");
  const userId = "940000000000000002";
  const identity = { userId, displayName: "Fixture member", avatarUrl: null, role: "Member" as const };
  const tokens = { accessToken: () => "access-fixture", refreshToken: () => "refresh-fixture", accessTokenExpiresAt: () => new Date(Date.now() + 3600_000) };
  let mode = "admin";
  const fetchMock = context.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const endpoint = String(input);
    if (mode === "unavailable") return new Response(null, { status: 503 });
    if (endpoint.endsWith("/token")) {
      const body = new URLSearchParams(String(init?.body));
      assert.equal(body.get("grant_type"), "refresh_token"); assert.equal(body.get("refresh_token"), "refresh-fixture");
      if (mode === "invalid-grant") return Response.json({ error: "invalid_grant" }, { status: 400 });
      return Response.json({ token_type: "Bearer", access_token: "renewed-access", refresh_token: "renewed-refresh", expires_in: 3600 });
    }
    if (endpoint.endsWith("/member")) return Response.json({ user: { id: userId }, nick: "Updated nickname", roles: mode === "denied" ? [] : [process.env.ROLE_ADMIN_ID] });
    return Response.json({ id: userId, username: "fixture" });
  });
  const old = new Date(Date.now() - 10 * 60_000);
  try {
    assert.equal(await getSessionForToken(undefined), null); assert.equal(await getSessionForToken("bad-token"), null);
    const fresh = await createSession(identity, tokens); const id = hashToken(fresh.token);
    let stored = await prisma.webSession.findUniqueOrThrow({ where: { id } });
    assert.notEqual(stored.accessToken, tokens.accessToken()); assert.equal(stored.id, id);
    assert.equal((await getSessionForToken(fresh.token))?.role, "Member"); assert.equal(fetchMock.mock.callCount(), 0);
    await prisma.webSession.update({ where: { id }, data: { membershipCheckedAt: old } });
    assert.equal((await getSessionForToken(fresh.token))?.role, "Admin");
    assert.equal((await prisma.webSession.findUniqueOrThrow({ where: { id } })).displayName, "Updated nickname");
    await prisma.webSession.update({ where: { id }, data: { accessTokenExpiresAt: old } });
    assert.equal((await getSessionForToken(fresh.token))?.role, "Admin");
    stored = await prisma.webSession.findUniqueOrThrow({ where: { id } });
    assert.equal(decrypt(stored.accessToken, Buffer.from(process.env.TOKEN_ENCRYPTION_KEY, "hex"), id), "renewed-access");
    mode = "unavailable"; await prisma.webSession.update({ where: { id }, data: { membershipCheckedAt: old } });
    await assert.rejects(getSessionForToken(fresh.token)); assert.ok(await prisma.webSession.findUnique({ where: { id } }));
    mode = "denied"; assert.equal(await getSessionForToken(fresh.token), null); assert.equal(await prisma.webSession.findUnique({ where: { id } }), null);
    const expired = await createSession(identity, tokens);
    await prisma.webSession.update({ where: { id: hashToken(expired.token) }, data: { expiresAt: old } });
    assert.equal(await getSessionForToken(expired.token), null);
    const wrongGuild = await createSession(identity, tokens);
    await prisma.webSession.update({ where: { id: hashToken(wrongGuild.token) }, data: { guildId: "940000000000000009" } });
    assert.equal(await getSessionForToken(wrongGuild.token), null);
    const invalid = await createSession(identity, tokens);
    await prisma.webSession.update({ where: { id: hashToken(invalid.token) }, data: { accessTokenExpiresAt: old } });
    mode = "invalid-grant"; assert.equal(await getSessionForToken(invalid.token), null);
  } finally {
    await prisma.webSession.deleteMany({ where: { userId } }); await prisma.$disconnect();
  }
});
