import { prisma } from "@oasis/database";
import type { BotHealth } from "@oasis/shared";
import { EventError } from "./cohosts";
import { saveVrcSession, sessionFailure, VrcSessionError } from "./vrcSession";
import { finishVrcLogin, isVrcCookieValid, startVrcLogin, VrcAuthError, type VrcChallenge } from "./vrcHelpers";

function reportFailure(error: unknown, stage: string) {
  const message = error instanceof VrcAuthError || error instanceof VrcSessionError ? error.message
    : stage === "session lookup" ? sessionFailure(stage, error).message : `VRChat ${stage} failed.`;
  console.warn("[Bot Health] " + message);
  return message;
}

export function vrchatAdmin(guildId: string) {
  const where = { id: guildId };
  let pending: { admin: string; challenge: VrcChallenge; until: number; attempts: number } | undefined;
  let busy = false;
  let nextLogin = 0;
  let cached: { until: number; result: Promise<BotHealth["vrchat"]> } | undefined;

  async function check(): Promise<BotHealth["vrchat"]> {
    const config = await prisma.guildConfig.findUnique({ where, select: { vrcLoginToken: true } });
    return config?.vrcLoginToken && await isVrcCookieValid(config.vrcLoginToken) ? "connected" : "disconnected";
  }

  function status() {
    if (!cached || cached.until <= Date.now()) {
      const result = check().catch(error => {
        reportFailure(error, "session lookup");
        return "unknown" as const;
      });
      cached = { result, until: Date.now() + 30000 };
    }
    return cached.result;
  }

  async function login(admin: string, code: string) {
    if (busy) throw new EventError(409, "A VRChat login is in progress.");
    const { VRC_USERNAME, VRC_PASSWORD } = process.env;
    if (!VRC_USERNAME || !VRC_PASSWORD) throw new EventError(503, "Configure VRChat credentials on the bot.");
    busy = true;
    let stage = "session lookup";
    try {
      const state = await check();
      if (state === "connected") {
        pending = undefined;
        cached = undefined;
        return { connected: true };
      }
      let cookie: string;
      stage = code ? "code verification" : "sign-in";
      if (code) {
        if (!pending || pending.admin !== admin || pending.until <= Date.now() || pending.attempts >= 5) {
          throw new EventError(409, "Start a new login to request another code.");
        }
        pending.attempts++;
        cookie = (await finishVrcLogin(pending.challenge, code)).cookie;
      } else {
        if (Date.now() < nextLogin) throw new EventError(429, "Wait a minute before starting another login.");
        nextLogin = Date.now() + 60000;
        pending = undefined;
        const result = await startVrcLogin(VRC_USERNAME, VRC_PASSWORD);
        if (result.challenge) {
          pending = { admin, challenge: result.challenge, until: Date.now() + 300000, attempts: 0 };
          return { method: result.challenge.method };
        }
        cookie = result.cookie;
      }
      stage = "session save";
      pending = undefined;
      await saveVrcSession(guildId, cookie);
      cached = undefined;
      return { connected: true };
    } catch (error) {
      if (error instanceof EventError) throw error;
      // A verified OTP cannot be reused. Reset the admin form if persistence fails.
      const status = stage === "session save" && code ? 409 : stage === "session lookup" ? 503 : 502;
      throw new EventError(status, reportFailure(error, stage));
    } finally {
      busy = false;
    }
  }
  return { status, login };
}
