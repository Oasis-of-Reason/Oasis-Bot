import { prisma } from "@oasis/database";
import type { BotHealth } from "@oasis/shared";
import { EventError } from "./cohosts";
import { finishVrcLogin, isVrcCookieValid, startVrcLogin, type VrcChallenge } from "./vrcHelpers";

export function vrchatAdmin(guildId: string) {
  const where = { id: guildId };
  let pending: { admin: string; challenge: VrcChallenge; until: number; attempts: number } | undefined;
  let busy = false;
  let nextLogin = 0;
  let cached: { until: number; result: Promise<BotHealth["vrchat"]> } | undefined;

  async function check(): Promise<BotHealth["vrchat"]> {
    try {
      const config = await prisma.guildConfig.findUnique({ where, select: { vrcLoginToken: true } });
      return config?.vrcLoginToken && await isVrcCookieValid(config.vrcLoginToken) ? "connected" : "disconnected";
    } catch {
      return "unknown";
    }
  }

  function status() {
    if (!cached || cached.until <= Date.now()) cached = { result: check(), until: Date.now() + 30000 };
    return cached.result;
  }

  async function login(admin: string, code: string) {
    if (busy) throw new EventError(409, "A VRChat login is in progress.");
    const { VRC_USERNAME, VRC_PASSWORD } = process.env;
    if (!VRC_USERNAME || !VRC_PASSWORD) throw new EventError(503, "Configure VRChat credentials on the bot.");
    busy = true;
    try {
      const state = await check();
      if (state === "unknown") throw new EventError(503, "Couldn’t check the current VRChat session.");
      if (state === "connected") {
        pending = undefined;
        cached = undefined;
        return { connected: true };
      }
      let cookie: string;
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
      await prisma.guildConfig.upsert({
        where, create: { id: guildId, vrcLoginToken: cookie }, update: { vrcLoginToken: cookie },
      });
      cached = undefined;
      pending = undefined;
      return { connected: true };
    } catch (error) {
      if (error instanceof EventError) throw error;
      throw new EventError(502, code ? "Couldn’t verify the code. Check the code or restart login." : "VRChat login failed. Check the bot credentials and try again.");
    } finally {
      busy = false;
    }
  }
  return { status, login };
}
