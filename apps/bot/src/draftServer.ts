import { browseEvents } from "./helpers/browseEvents";
import { instanceFeed } from "./helpers/groupInstances";
import { vrchatAdmin } from "./helpers/botHealth";
import { purchasePremium } from "./helpers/premium";
import { cookieLeaderboard } from "./helpers/cookieLeaderboard";
import { claimDailyCookies } from "./helpers/dailyCookies";
import { changeAttendance, eventDetails } from "./helpers/attendance";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { ChannelType, type Client } from "discord.js";
import { draftLimit, parseDraft, posterLimit, serviceInfo, type BotHealth } from "@oasis/shared";
import { prisma } from "@oasis/database";
import { EventError, lookupCohosts, validateCohosts } from "./helpers/cohosts";
import { manageEvent } from "./helpers/manageEvent";
import { createDraft } from "./helpers/createDraft";

async function readPoster(file: FormDataEntryValue | null) {
  if (!file || (typeof file !== "string" && !file.size)) return;
  if (typeof file === "string" || file.size > posterLimit) throw Error("Invalid poster size");
  const attachment = Buffer.from(await file.arrayBuffer());
  const header = attachment.subarray(0, 12).toString("hex");
  const extension = header.startsWith("89504e470d0a1a0a") ? "png" : header.startsWith("ffd8ff") ? "jpg"
    : /^47494638(37|39)61/.test(header) ? "gif" : /^52494646.{8}57454250/.test(header) ? "webp" : null;
  if (!extension) throw Error("Invalid poster format");
  return { attachment, name: "poster." + extension };
}

export function startDraftServer(client: Client, port = 3210, address = "0.0.0.0") {
  const path = process.env.DRAFT_KEY_FILE;
  if (!path && process.env.DRAFT_KEY === undefined) return; // Standalone Discord bot
  const secret = (path ? readFileSync(path, "utf8") : process.env.DRAFT_KEY!).trim();
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw Error("Invalid draft service key");
  const guildId = process.env.OASIS_GUILD_ID!;
  const instances = instanceFeed(guildId);
  const vrchat = vrchatAdmin(guildId);
  const teamRoles = [process.env.ROLE_COMMUNITY_GUIDE_ID, process.env.ROLE_MODERATOR_ID, process.env.ROLE_ADMIN_ID];
  const roles = [process.env.ROLE_EVENT_HOST_ID, ...teamRoles];
  const completed = new Map<string, Awaited<ReturnType<typeof manageEvent>>>();
  const busy = new Set<string>();
  return createServer(async (req, res) => {
    const reply = (status: number, data: object) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    };
    const hostId = String(req.headers["x-host-id"] || "");
    const requestId = String(req.headers["x-request-id"] || "");
    const attendance = /^\/attendance\/([1-9]\d{0,9})\/(details|preview|join|withdraw)$/.exec(req.url ?? "");
    const lookup = req.url === "/drafts/cohosts";
    const leaderboard = req.url === "/cookies/leaderboard";
    const daily = req.url === "/cookies/daily";
    const premium = /^\/premium\/(\d{1,15})$/.exec(req.url ?? "");
    const browse = /^\/browse\/([1-9]\d{0,8})\/(all|discord|vrchat|cinema)(\/upcoming)?$/.exec(req.url ?? "");
    const groupInstances = req.url === "/vrchat/instances";
    const health = req.url === "/admin/health";
    const login = req.url === "/admin/vrchat";
    const readOnly = health || groupInstances || !!browse || leaderboard || lookup || attendance?.[2] === "details" || attendance?.[2] === "preview";
    const target = /^\/drafts\/([1-9]\d{0,9})\/(edit|publish|vrchat|duplicate|delete)$/.exec(req.url ?? "");
    if (req.method !== "POST" || (req.url !== "/drafts" && !target && !readOnly && !attendance && !premium && !login && !daily) || req.headers.authorization !== "Bearer " + secret ||
        !/^\d{17,20}$/.test(hostId) || !/^[a-f0-9-]{36}$/.test(requestId) || !guildId) return reply(403, {});
    const key = hostId + ":" + req.url + ":" + requestId;
    if (!readOnly && busy.has(hostId)) return reply(409, { error: "Another change is in progress." });
    if (!readOnly) busy.add(hostId);
    try {
      const guild = await client.guilds.fetch(guildId);
      if (groupInstances) {
        const viewer = await guild.members.fetch(hostId).catch(() => null);
        if (!viewer) return reply(403, { error: "Discord server membership required." });
        const rows = await instances();
        return rows ? reply(200, { instances: rows }) : reply(503, { error: "VRChat unavailable." });
      }
      const member = await guild.members.fetch({ user: hostId, force: true }).catch(() => null);
      if (health || login) {
        const allowed = login ? [process.env.ROLE_ADMIN_ID] : teamRoles;
        if (!member || member.pending || !allowed.some(id => id && member.roles.cache.has(id))) {
          return reply(403, { error: login ? "Admin role required." : "Team access required." });
        }
        if (health) {
          const state = await vrchat.status();
          return reply(200, {
            ...serviceInfo(), online: client.isReady(), vrchat: state,
            configured: !!(process.env.VRC_USERNAME && process.env.VRC_PASSWORD),
          } satisfies BotHealth);
        }
        let code = "";
        for await (const chunk of req) {
          code += chunk;
          if (code.length > 6) return reply(400, { error: "Invalid code." });
        }
        if (code && !/^\d{6}$/.test(code)) return reply(400, { error: "Enter a six-digit code." });
        return reply(200, await vrchat.login(hostId, code));
      }
      if (daily) {
        if (!member || member.pending) return reply(403, { error: "Discord server membership required." });
        return reply(200, await claimDailyCookies(guild.id, member.id));
      }
      if (premium) {
        if (!member) return reply(403, { error: "Discord server membership required." });
        const result = await purchasePremium(guild, member.id, member.id, Number(premium[1]));
        if (!result.canBuy) return reply(409, { error: result.error });
        return reply(200, { expires: result.newExpiration.getTime(), balance: result.newCookies });
      }
      if (browse) {
        if (!member) return reply(403, { error: "Discord server membership required." });
        return reply(200, await browseEvents(member, Number(browse[1]), browse[2], !!browse[3]));
      }
      if (leaderboard) {
        if (!member) return reply(403, { error: "Discord server membership required." });
        const top = await cookieLeaderboard(guild);
        return reply(200, { leaders: top.map(({ userId, name, cookies }) => ({
          name: name || "Member …" + userId.slice(-4), cookies, self: userId === hostId,
        })) });
      }
      if (attendance) {
        if (!member) return reply(403, { error: "Discord server membership required." });
        const id = Number(attendance[1]);
        if (id > 2147483647) return reply(404, { error: "Event not found." });
        if (attendance[2] === "preview") {
          if (!roles.some(id => id && member.roles.cache.has(id))) return reply(403, { error: "An Event Host role or higher is required." });
          return reply(200, await eventDetails(member, id, true));
        }
        const warning = attendance[2] === "details" ? undefined : await changeAttendance(member, id, attendance[2] === "join");
        return reply(200, { ...await eventDetails(member, id), warning });
      }
      if (!member || !roles.some(id => id && member.roles.cache.has(id))) return reply(403, { error: "An Event Host role or higher is required." });
      const canDelete = [process.env.ROLE_MODERATOR_ID, process.env.ROLE_ADMIN_ID].some(id => id && member.roles.cache.has(id));
      const prior = completed.get(key);
      if (prior) return reply(200, prior);
      const config = await prisma.guildConfig.findUnique({ where: { id: guildId }, select: { draftChannelId: true } });
      const channel = config?.draftChannelId ? await guild.channels.fetch(config.draftChannelId) : null;
      if (channel?.type !== ChannelType.GuildText || channel.guildId !== guildId ||
          !channel.permissionsFor(member)?.has("ViewChannel")) return reply(403, { error: "Check your access to the Discord drafting channel." });
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > draftLimit) return reply(413, { error: "The poster is too large." });
        chunks.push(chunk);
      }
      let form, input, poster;
      try {
        form = await new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { "content-type": req.headers["content-type"] || "" } }).formData();
        if (!target && !lookup) input = parseDraft(form);
        poster = await readPoster(form.get("poster"));
      } catch {
        return reply(400, { error: "Check the event details, future start time and poster format." });
      }
      if (lookup) return reply(200, { members: await lookupCohosts(guild, hostId, form) });
      const result = target
        ? await manageEvent(client, guild, hostId, Number(target[1]), target[2], form, channel, canDelete, poster)
        : await createDraft(channel, hostId, input!, poster, undefined, await validateCohosts(guild, hostId, form));
      completed.set(key, result);
      setTimeout(() => completed.delete(key), 3600000).unref();
      reply(201, result);
    } catch (error) {
      if (error instanceof EventError) return reply(error.status, { error: error.message });
      console.error("Event operation failed", requestId);
      if (premium) return reply(502, { error: "Couldn’t confirm your purchase. Refresh to check your subscription." });
      if (attendance) return reply(502, { error: "Couldn’t confirm attendance. Reopen the event to check your status." });
      reply(502, { error: "The bot couldn’t complete this request. Check Discord and My Events before retrying." });
    } finally { if (!readOnly) busy.delete(hostId); }
  }).listen(port, address);
}
