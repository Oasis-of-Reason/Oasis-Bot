import "server-only";
import { readFileSync } from "node:fs";
import { encryptionKey } from "./security";
import type { RoleIds } from "@oasis/shared";

function setting(name: string): string {
  const file = process.env[`${name}_FILE`];
  return (file ? readFileSync(file, "utf8") : process.env[name] ?? "").trim();
}

export function getBotConfig() {
  const origin = new URL(setting("BOT_INTERNAL_URL") || "http://bot:3210");
  if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password ||
      origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("BOT_INTERNAL_URL must be a plain HTTP(S) origin");
  }
  const secret = setting("DRAFT_KEY");
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error("Invalid draft service key");
  return { origin: origin.origin, secret };
}

export function getPublicOrigin(): string {
  const appUrl = new URL(setting("APP_URL") || "http://localhost:3000");
  if (appUrl.username || appUrl.password || appUrl.pathname !== "/" || appUrl.search || appUrl.hash) throw new Error("APP_URL must be a plain origin");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname);
  const localTest = setting("OASIS_LOCAL_TEST") === "1";
  if (localTest && !local) throw new Error("Local test mode requires a loopback APP_URL");
  if (appUrl.protocol !== "https:" && !(local && appUrl.protocol === "http:" && (process.env.NODE_ENV !== "production" || localTest))) throw new Error("APP_URL must use HTTPS outside local development");
  return appUrl.origin;
}

export function getConfig() {
  const appUrl = new URL(getPublicOrigin());
  const localTest = setting("OASIS_LOCAL_TEST") === "1";
  const roles: RoleIds = {
    Member: setting("ROLE_MEMBER_ID"), "Event Host": setting("ROLE_EVENT_HOST_ID"),
    "Community Guide": setting("ROLE_COMMUNITY_GUIDE_ID"), Moderator: setting("ROLE_MODERATOR_ID"), Admin: setting("ROLE_ADMIN_ID"),
  };
  const guildId = setting("OASIS_GUILD_ID");
  const clientId = setting("DISCORD_CLIENT_ID");
  const configuredRoles = Object.values(roles).filter(Boolean);
  if (![guildId, clientId, ...configuredRoles].every(id => /^\d{17,20}$/.test(id)) || !configuredRoles.length || (!localTest && configuredRoles.length !== 5)) throw new Error("Configure the Discord application, guild and role IDs (all five are required outside local test mode)");
  if (new Set(configuredRoles).size !== configuredRoles.length) throw new Error("Role IDs must be distinct");
  const clientSecret = setting("DISCORD_CLIENT_SECRET");
  if (!clientSecret) throw new Error("Configure DISCORD_CLIENT_SECRET");
  const databaseUrl = setting("DATABASE_URL");
  if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
  return {
    appUrl: appUrl.origin, secure: appUrl.protocol === "https:", clientId, clientSecret,
    callbackUrl: `${appUrl.origin}/auth/callback`, guildId, roles,
    key: encryptionKey(setting("TOKEN_ENCRYPTION_KEY")),
  };
}

export const cookieNames = () => {
  // Local Docker testing uses HTTP on loopback, where __Host cookies cannot be
  // used. Production keeps the secure prefix and always requires HTTPS.
  const prefix = process.env.NODE_ENV === "production" && setting("OASIS_LOCAL_TEST") !== "1" ? "__Host-" : "";
  return { session: `${prefix}oasis_session`, oauth: `${prefix}oasis_oauth` };
};
