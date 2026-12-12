import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { beginOAuth, exchangeCode, fetchIdentity, MembershipDenied, DiscordUnavailable } from "../apps/web/src/lib/discord";
import { getConfig, cookieNames } from "../apps/web/src/lib/config";

function configure() {
  process.env.APP_URL = "https://community.example.com";
  process.env.DISCORD_CLIENT_ID = "100000000000000000";
  process.env.DISCORD_CLIENT_SECRET = "test-client-secret";
  process.env.OASIS_GUILD_ID = "200000000000000000";
  process.env.TOKEN_ENCRYPTION_KEY = "ab".repeat(32);
  for (const [index, name] of ["MEMBER", "EVENT_HOST", "COMMUNITY_GUIDE", "MODERATOR", "ADMIN"].entries()) process.env[`ROLE_${name}_ID`] = `30000000000000000${index}`;
}
configure();

test("public test mode permits partial role mappings while requiring HTTPS and secure cookies", async () => {
  const previous = { ...process.env };
  try {
    process.env.NODE_ENV = "production";
    process.env.OASIS_PUBLIC_TEST = "1";
    delete process.env.OASIS_LOCAL_TEST;
    for (const name of ["EVENT_HOST", "COMMUNITY_GUIDE", "MODERATOR", "ADMIN"]) process.env[`ROLE_${name}_ID`] = "";
    assert.equal(getConfig().secure, true);
    assert.equal(cookieNames().oauth, "__Host-oasis_oauth");
    const flow = await beginOAuth();
    assert.equal(flow.url.searchParams.get("redirect_uri"), "https://community.example.com/auth/callback");
    process.env.ROLE_MEMBER_ID = "";
    assert.throws(getConfig, /role IDs/);
    process.env.ROLE_MEMBER_ID = previous.ROLE_MEMBER_ID;
    process.env.APP_URL = "http://community.example.com";
    assert.throws(getConfig, /public HTTPS/);
    process.env.APP_URL = "https://localhost:3100";
    assert.throws(getConfig, /public HTTPS/);
    process.env.APP_URL = "https://community.example.com";
    process.env.OASIS_LOCAL_TEST = "1";
    assert.throws(getConfig, /either local or public/);
    delete process.env.OASIS_LOCAL_TEST;
    delete process.env.OASIS_PUBLIC_TEST;
    assert.throws(getConfig, /all five/);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});

test("OAuth requests minimal scopes with unpredictable state and S256 PKCE", async () => {
  const first = await beginOAuth(); const second = await beginOAuth();
  assert.notEqual(first.state, second.state); assert.notEqual(first.verifier, second.verifier);
  assert.equal(first.url.origin, "https://discord.com");
  assert.equal(first.url.searchParams.get("scope"), "identify guilds.members.read");
  assert.equal(first.url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(first.url.searchParams.get("redirect_uri"), "https://community.example.com/auth/callback");
  assert.ok(!first.url.toString().includes("test-client-secret"));
});
test("OAuth rejects wrong state, issuer and duplicate callback parameters before exchange", async () => {
  const flow = await beginOAuth();
  await assert.rejects(exchangeCode(new URL("https://community.example.com/auth/callback?state=attacker&code=abc"), flow.state, flow.verifier));
  await assert.rejects(exchangeCode(new URL(`https://community.example.com/auth/callback?state=${flow.state}&code=abc&iss=https://attacker.example`), flow.state, flow.verifier));
  await assert.rejects(exchangeCode(new URL(`https://community.example.com/auth/callback?state=${flow.state}&code=abc&code=def`), flow.state, flow.verifier));
});
test("successful exchange sends credentials only to token endpoint with code verifier", async context => {
  const flow = await beginOAuth();
  context.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), "https://discord.com/api/oauth2/token");
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get("code_verifier"), flow.verifier);
    assert.equal(body.get("client_secret"), "test-client-secret");
    return Response.json({ access_token: "access-test", token_type: "Bearer", expires_in: 3600, refresh_token: "refresh-test" });
  });
  const result = await exchangeCode(new URL(`https://community.example.com/auth/callback?state=${flow.state}&code=abc`), flow.state, flow.verifier);
  assert.equal(result.accessToken(), "access-test"); assert.equal(result.refreshToken(), "refresh-test");
});

test("callback exchange accepts an actual NextRequest URL wrapper", async context => {
  const flow = await beginOAuth();
  const request = new NextRequest(`http://0.0.0.0:3000/auth/callback?state=${flow.state}&code=framework-code`);
  assert.equal(request.nextUrl instanceof URL, false);
  context.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get("code"), "framework-code");
    assert.equal(body.get("redirect_uri"), "https://community.example.com/auth/callback");
    return Response.json({ access_token: "access-test", token_type: "Bearer", expires_in: 3600, refresh_token: "refresh-test" });
  });
  const result = await exchangeCode(request.nextUrl, flow.state, flow.verifier);
  assert.equal(result.accessToken(), "access-test");
});
test("Discord identity uses guild nickname and requested role precedence", async context => {
  context.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => String(input).endsWith("/member")
    ? Response.json({ user: { id: "400000000000000000" }, nick: "Community nickname", roles: [process.env.ROLE_MEMBER_ID, process.env.ROLE_ADMIN_ID] })
    : Response.json({ id: "400000000000000000", username: "username", global_name: "Display name", avatar: null }));
  const identity = await fetchIdentity("test-access");
  assert.equal(identity.displayName, "Community nickname"); assert.equal(identity.role, "Admin"); assert.equal(identity.avatarUrl, null);
});
test("ineligible/pending members are denied and transient failures fail closed", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => String(input).endsWith("/member")
    ? Response.json({ user: { id: "400000000000000000" }, roles: [] })
    : Response.json({ id: "400000000000000000", username: "user" }));
  await assert.rejects(fetchIdentity("test-access"), MembershipDenied);
  fetchMock.mock.mockImplementation(async (input: RequestInfo | URL) => String(input).endsWith("/member")
    ? Response.json({ user: { id: "400000000000000000" }, roles: [process.env.ROLE_MEMBER_ID], pending: true })
    : Response.json({ id: "400000000000000000", username: "user" }));
  await assert.rejects(fetchIdentity("test-access"), MembershipDenied);
  fetchMock.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(fetchIdentity("test-access"), DiscordUnavailable);
});
test("configuration rejects duplicate roles and production HTTP origins", () => {
  const old = process.env.ROLE_ADMIN_ID; process.env.ROLE_ADMIN_ID = process.env.ROLE_MEMBER_ID;
  assert.throws(getConfig, /distinct/); process.env.ROLE_ADMIN_ID = old;
  process.env.APP_URL = "http://community.example.com"; assert.throws(getConfig, /HTTPS/);
  process.env.APP_URL = "https://community.example.com";
});

test("local Docker mode permits only loopback and configured existing roles", () => {
  const oldEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "production"; process.env.OASIS_LOCAL_TEST = "1";
  process.env.APP_URL = "http://localhost:3100";
  const member = process.env.ROLE_MEMBER_ID; process.env.ROLE_MEMBER_ID = "";
  try {
    const config = getConfig(); assert.equal(config.secure, false);
    assert.equal(cookieNames().session, "oasis_session");
    process.env.APP_URL = "https://community.example.com";
    assert.throws(getConfig, /loopback/);
    delete process.env.OASIS_LOCAL_TEST;
    process.env.APP_URL = "http://localhost:3100";
    assert.throws(getConfig, /HTTPS/);
    assert.equal(cookieNames().session, "__Host-oasis_session");
  } finally {
    process.env.ROLE_MEMBER_ID = member; process.env.APP_URL = "https://community.example.com";
    delete process.env.OASIS_LOCAL_TEST;
    if (oldEnvironment === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldEnvironment;
  }
});
