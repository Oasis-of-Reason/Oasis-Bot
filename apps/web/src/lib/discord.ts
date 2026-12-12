import "server-only";
import * as oauth from "oauth4webapi";
import { highestRole, type CommunityRole } from "@oasis/shared";
import { getConfig } from "./config";

const server: oauth.AuthorizationServer = {
  issuer: "https://discord.com",
  authorization_endpoint: "https://discord.com/oauth2/authorize",
  token_endpoint: "https://discord.com/api/oauth2/token",
};
export class MembershipDenied extends Error {}
export class DiscordUnavailable extends Error {}
export interface Identity { userId: string; displayName: string; avatarUrl: string | null; role: CommunityRole }
function oauthClient() {
  const config = getConfig();
  return { config, client: { client_id: config.clientId } satisfies oauth.Client, auth: oauth.ClientSecretPost(config.clientSecret) };
}
export async function beginOAuth() {
  const { config } = oauthClient();
  const state = oauth.generateRandomState(); const verifier = oauth.generateRandomCodeVerifier();
  const url = new URL(server.authorization_endpoint!);
  url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.callbackUrl, response_type: "code", scope: "identify guilds.members.read", state, code_challenge: await oauth.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256" }).toString();
  return { state, verifier, url };
}
function tokens(result: oauth.TokenEndpointResponse) {
  if (!result.expires_in || result.expires_in <= 0) throw new Error("Missing token expiry");
  const expiresAt = new Date(Date.now() + result.expires_in * 1000);
  return {
    accessToken: () => result.access_token,
    accessTokenExpiresAt: () => expiresAt,
    hasRefreshToken: () => !!result.refresh_token,
    refreshToken: () => { if (!result.refresh_token) throw new Error("Missing refresh token"); return result.refresh_token; },
  };
}
export async function exchangeCode(callback: URL, state: string, verifier: string) {
  const { config, client, auth } = oauthClient();
  // NextRequest.nextUrl is a NextURL wrapper, not a native URL at runtime.
  // Its searchParams is native and accepted by oauth4webapi in both cases.
  const params = oauth.validateAuthResponse(server, client, callback.searchParams, state);
  const response = await oauth.authorizationCodeGrantRequest(server, client, auth, params, config.callbackUrl, verifier, { signal: AbortSignal.timeout(10_000) });
  return tokens(await oauth.processAuthorizationCodeResponse(server, client, response));
}
export async function refreshTokens(token: string) {
  const { client, auth } = oauthClient();
  const response = await oauth.refreshTokenGrantRequest(server, client, auth, token, { signal: AbortSignal.timeout(10_000) });
  return tokens(await oauth.processRefreshTokenResponse(server, client, response));
}

async function discordGet(path: string, token: string) {
  const response = await fetch(`https://discord.com/api/v10${path}`, {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if ([401, 403, 404].includes(response.status)) throw new MembershipDenied("Discord access or guild membership is no longer valid");
  if (!response.ok) throw new DiscordUnavailable("Discord could not verify your membership");
  return response.json();
}
export async function fetchIdentity(token: string): Promise<Identity> {
  const config = getConfig();
  const [user, member] = await Promise.all([discordGet("/users/@me", token), discordGet(`/users/@me/guilds/${config.guildId}/member`, token)]);
  if (!/^\d{17,20}$/.test(user.id) || member.user?.id !== user.id || !Array.isArray(member.roles) || !member.roles.every((id: unknown) => typeof id === "string")) throw new MembershipDenied("Invalid membership response");
  const role = highestRole(member.roles, config.roles);
  if (!role || member.pending) throw new MembershipDenied("An eligible Oasis community role is required");
  const avatar = member.avatar || user.avatar;
  const safeAvatar = typeof avatar === "string" && /^(a_)?[a-f\d]+$/.test(avatar);
  const avatarUrl = safeAvatar ? (member.avatar
    ? `https://cdn.discordapp.com/guilds/${config.guildId}/users/${user.id}/avatars/${avatar}.png?size=80`
    : `https://cdn.discordapp.com/avatars/${user.id}/${avatar}.png?size=80`) : null;
  return { userId: user.id, displayName: String(member.nick || user.global_name || user.username).slice(0, 191), avatarUrl, role };
}
