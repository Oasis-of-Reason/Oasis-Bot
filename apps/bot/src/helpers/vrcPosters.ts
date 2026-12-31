import axios, { type AxiosInstance } from "axios";
import { join } from "node:path";
import sharp from "sharp";
import type { Event } from "@prisma/client";
import type { Guild } from "discord.js";
import { prisma } from "@oasis/database";
import { EventError } from "./cohosts";
import { defaultPoster, eventPoster } from "./eventPoster";
import { subtypeImageMap } from "./vrcHelpers";

const filePattern = /^file_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const maxBytes = 8 * 1024 * 1024;
const fallbackIds = new Set([...Object.values(subtypeImageMap), "file_969fc1a3-be17-450b-9c7d-e3609358779e"]);

function attachmentId(url: string) {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  const match = parsed?.origin === "https://cdn.discordapp.com" && !parsed.username && !parsed.password
    ? /^\/attachments\/\d+\/(\d+)\/[^/]+$/.exec(parsed.pathname) : null;
  if (!match) {
    throw new EventError(400, "Replace the poster with a Discord image attachment before publishing.");
  }
  return match[1];
}

const logos = new Map<number, Buffer>();
async function posterLogo(width: number, height: number) {
  // Position within the centred 16:9 preview without cropping the upload itself.
  const cropHeight = Math.min(height, width * 9 / 16);
  const cropWidth = cropHeight * 16 / 9;
  const padding = Math.round(cropHeight * 24 / 1080);
  // Keep 256px per 1920px of poster width, with room for padding on thin panoramas.
  const size = Math.max(1, Math.min(256, Math.round(width * 256 / 1920), Math.floor(cropHeight) - 2 * padding));
  let input = logos.get(size);
  if (!input) {
    input = await sharp(join(__dirname, "../../../web/public/images/logo.png"))
      .resize(size, size, { fit: "inside" }).png().toBuffer();
    logos.set(size, input);
  }
  return { input, left: Math.floor((width - cropWidth) / 2) + padding,
    top: Math.floor((height + cropHeight) / 2) - padding - size };
}

export async function posterPng(bytes: Buffer) {
  try {
    if (bytes.length > maxBytes) throw Error();
    const image = sharp(bytes, { limitInputPixels: 32_000_000, pages: 1 });
    const { format, autoOrient: { width, height } } = await image.metadata();
    if (!["png", "jpeg", "gif", "webp"].includes(format ?? "")) throw Error();
    const scale = Math.min(1, 1920 / width, 1080 / height);
    const logo = await posterLogo(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    return await image.rotate().resize(1920, 1080, { fit: "inside", withoutEnlargement: true })
      .composite([logo]).png().toBuffer();
  } catch {
    throw new EventError(400, "Use a valid PNG, JPEG, GIF or WebP poster up to 8 MB and 32 megapixels.");
  }
}

async function downloadPoster(guild: Guild, event: Event, id: string) {
  let url = event.imageUrl!;
  for (const [threadId, messageId] of [
    [event.publishedThreadId, event.publishedThreadMessageId], [event.draftThreadId, event.draftThreadMessageId],
  ]) {
    if (parseInt(new URL(url).searchParams.get("ex") ?? "", 16) * 1000 > Date.now() + 60000) break;
    if (!threadId || !messageId) continue;
    const thread = await guild.channels.fetch(threadId).catch(() => null);
    if (thread?.isThread() && thread.guildId === guild.id) {
      url = await eventPoster(thread, { imageUrl: url, publishedThreadMessageId: messageId }) ?? url;
    }
  }
  // Never send the VRChat client's cookies to Discord or follow a redirect.
  if (attachmentId(url) !== id) throw new EventError(409, "The poster changed. Refresh and try again.");
  const res = await axios.get<Buffer>(url, {
    timeout: 8000, maxRedirects: 0, maxContentLength: maxBytes, responseType: "arraybuffer",
  }).catch(() => null);
  if (!res) throw new EventError(502, "Couldn’t download the Discord poster. Replace the poster and retry.");
  return posterPng(res.data);
}

export function apiFailure(operation: string, status: number) {
  const hint = status === 401 ? "Ask an admin to check Bot Health."
    : status === 403 ? "Check the bot’s VRChat permissions."
    : status === 429 ? "VRChat is rate limiting requests. Try again later."
    : operation === "poster upload" ? "Check the image and the bot’s gallery capacity." : "Check the event on VRChat.";
  return new EventError(502, `VRChat ${operation} failed (HTTP ${status}). ${hint}`);
}

async function removeFile(http: AxiosInstance, fileId: string) {
  if (!filePattern.test(fileId) || fallbackIds.has(fileId)) return "skip";
  const result = await http.delete("/file/" + fileId, { timeout: 4000 }).catch(() => null);
  if (!result || result.status === 429 || result.status === 401 || result.status >= 500) return "pause";
  return result.status === 404 || (result.status >= 200 && result.status < 300) ? "removed" : "skip";
}

export type PosterScope = { guildId: string; groupId: string };

// Only files returned by our uploads enter this table. Never sweep the account gallery.
export async function cleanPosters(http: AxiosInstance, scope: PosterScope, limit = 100) {
  const now = new Date();
  const due = await prisma.vrcEventPoster.findMany({
    where: { ...scope, deleteAfter: { lte: now } }, orderBy: { deleteAfter: "asc" }, take: limit,
  });
  for (const { fileId, eventId } of due) {
    const references = await prisma.event.findMany({
      where: { vrcImageId: fileId }, select: { startTime: true, lengthMinutes: true },
    });
    const end = Math.max(...references.map(row => +row.startTime + (row.lengthMinutes || 60) * 60000));
    if (end > +now) {
      await prisma.vrcEventPoster.update({ where: { fileId }, data: { deleteAfter: new Date(end) } });
      continue;
    }
    const result = await removeFile(http, fileId);
    if (result === "pause") {
      console.warn("VRChat poster cleanup paused. Will retry on the next sweep.");
      break;
    }
    if (result === "skip") {
      console.warn("VRChat refused poster cleanup for event", eventId);
      continue;
    }
    await prisma.$transaction([
      prisma.event.updateMany({ where: { id: eventId, guildId: scope.guildId, vrcImageId: fileId }, data: { vrcImageId: null } }),
      prisma.vrcEventPoster.deleteMany({ where: { ...scope, fileId } }),
    ]);
  }
}

export async function preparePoster(http: AxiosInstance, guild: Guild, event: Event, scope: PosterScope,
  deleteAfter: Date, override?: string) {
  if (override) {
    if (!filePattern.test(override) || await prisma.vrcEventPoster.findUnique({ where: { fileId: override } })) {
      throw new EventError(400, "Choose a permanent VRChat image ID or omit it to use the event poster.");
    }
    return { fileId: override, uploaded: false };
  }
  const id = event.imageUrl && attachmentId(event.imageUrl);
  if (!id || id === attachmentId(defaultPoster)) {
    return { fileId: subtypeImageMap[event.subtype.toLowerCase()], uploaded: false };
  }
  // A legacy upload for the same attachment has no watermark. Replace it once on republish.
  const posterKey = "logo3:" + id;
  const previous = event.vrcImageId && await prisma.vrcEventPoster.findFirst({
    where: { ...scope, eventId: event.id, attachmentId: posterKey, fileId: event.vrcImageId },
  });
  if (previous) return { fileId: previous.fileId, uploaded: false };

  const png = await downloadPoster(guild, event, id);
  const form = new FormData();
  form.set("tag", "gallery");
  form.set("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "poster.png");
  const response = await http.post("/file/image", form).catch(() => null);
  if (!response) throw new EventError(502, "Couldn’t confirm the poster upload. Check the VRChat gallery.");
  if (response.status < 200 || response.status >= 300) throw apiFailure("poster upload", response.status);
  const fileId: unknown = response.data?.id;
  if (typeof fileId !== "string" || !filePattern.test(fileId) || fallbackIds.has(fileId)) {
    throw new EventError(502, "VRChat did not return a valid poster ID.");
  }
  try {
    await prisma.vrcEventPoster.create({ data: { ...scope, fileId, eventId: event.id, attachmentId: posterKey, deleteAfter } });
  } catch (error) {
    // Never remove a duplicate ID that might already be in use.
    if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) {
      if (await removeFile(http, fileId) !== "removed") console.warn("Check VRChat gallery for untracked poster", fileId);
    }
    throw new EventError(502, "Couldn’t record the VRChat poster. The event was not published.");
  }
  return { fileId, uploaded: true };
}
