import "server-only";
import { readFileSync } from "node:fs";
import { encryptionKey } from "./security";
import type { RoleIds } from "@oasis/shared";

function setting(name: string): string {
  const file = process.env[`${name}_FILE`];
  return (file ? readFileSync(file, "utf8") : process.env[name] ?? "").trim();
}

export function getPublicOrigin(): string {
  const appUrl = new URL(setting("APP_URL") || "http://localhost:3000");
  if (appUrl.username || appUrl.password || appUrl.pathname !== "/" || appUrl.search || appUrl.hash) throw new Error("APP_URL must be a plain origin");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname);
  const localTest = setting("OASIS_LOCAL_TEST") === "1";
  const publicTest = setting("OASIS_PUBLIC_TEST") === "1";
  if (localTest && publicTest) throw new Error("Choose either local or public test mode");
  if (publicTest && (local || appUrl.protocol !== "https:")) throw new Error("Public test mode requires a public HTTPS APP_URL");
  if (localTest && !local) throw new Error("Local test mode requires a loopback APP_URL");
  if (appUrl.protocol !== "https:" && !(local && appUrl.protocol === "http:" && (process.env.NODE_ENV !== "production" || localTest))) throw new Error("APP_URL must use HTTPS outside local development");
  return appUrl.origin;
}

export function getConfig() {
  const appUrl = new URL(getPublicOrigin());
  const localTest = setting("OASIS_LOCAL_TEST") === "1";
  const publicTest = setting("OASIS_PUBLIC_TEST") === "1";
  const roles: RoleIds = {
    Member: setting("ROLE_MEMBER_ID"), "Event Host": setting("ROLE_EVENT_HOST_ID"),
    "Community Guide": setting("ROLE_COMMUNITY_GUIDE_ID"), Moderator: setting("ROLE_MODERATOR_ID"), Admin: setting("ROLE_ADMIN_ID"),
  };
  const guildId = setting("OASIS_GUILD_ID");
  const clientId = setting("DISCORD_CLIENT_ID");
  const configuredRoles = Object.values(roles).filter(Boolean);
  if (![guildId, clientId, ...configuredRoles].every(id => /^\d{17,20}$/.test(id)) || !configuredRoles.length || (!(localTest || publicTest) && configuredRoles.length !== 5)) throw new Error("Configure the Discord application, guild and role IDs (all five are required outside explicit test modes)");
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
