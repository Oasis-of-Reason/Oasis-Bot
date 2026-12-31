import "server-only";
import { draftLimit, canHost, canDeleteEvent } from "@oasis/shared";
import { prisma } from "@oasis/database";
import { getSession } from "@/lib/session";
import { getBotConfig, getConfig, getPublicOrigin } from "@/lib/config";
import { isSameOrigin } from "@/lib/security";

const reply = (body: object, status: number) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function submitEvent(request: Request, target: string) {
  if (!isSameOrigin(request.headers.get("origin"), getPublicOrigin())) return reply({ error: "Forbidden" }, 403);
  const user = await getSession();
  if (!user || !canHost(user.role)) return reply({ error: "Event Host access required." }, user ? 403 : 401);
  if (target.endsWith("/delete") && !canDeleteEvent(user.role)) return reply({ error: "Moderator or Admin access required." }, 403);
  const lookup = target === "/cohosts";
  if (target && !lookup) {
    const owned = await prisma.event.findFirst({ where: { id: Number(target.split("/")[1]), hostId: user.userId, guildId: getConfig().guildId }, select: { id: true } });
    if (!owned) return reply({ error: "Event not found." }, 404);
  }
  const type = request.headers.get("content-type") ?? "";
  const size = Number(request.headers.get("content-length"));
  const key = request.headers.get("x-request-id") ?? "";
  if (!type.startsWith("multipart/form-data;") || !/^[a-f0-9-]{36}$/.test(key)) return reply({ error: "Invalid form." }, 400);
  if (!request.body || size > draftLimit) return reply({ error: "Use a poster of 8 MB or less." }, 413);
  try {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > draftLimit) {
        await reader.cancel();
        return reply({ error: "Use a poster of 8 MB or less." }, 413);
      }
      chunks.push(value);
    }
    const { origin, secret } = getBotConfig();
    const response = await fetch(origin + "/drafts" + target, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60000),
      headers: { "content-type": type, "x-host-id": user.userId, "x-request-id": key, authorization: "Bearer " + secret },
      body: new Uint8Array(Buffer.concat(chunks)),
    });
    const result = await response.json();
    if (!response.ok) return reply({ error: result.error || "Draft creation failed." }, response.status);
    if (lookup) return reply({ members: result.members, hostId: user.userId }, 200);
    if (target.endsWith("/vrchat")) return reply({ id: result.id }, 200);
    if (target.endsWith("/delete") && result.deleted === true) return reply(result, 200);
    if (!/^\d{17,20}$/.test(result.threadId)) throw Error("Invalid thread");
    return reply({ id: result.id, url: "https://discord.com/channels/" + getConfig().guildId + "/" + result.threadId }, 201);
  } catch {
    if (target.endsWith("/vrchat")) return reply({ error: "Check the VRChat calendar before retrying." }, 503);
    if (lookup) return reply({ error: "Unable to reach Discord. Try again." }, 503);
    return reply({ error: "Couldn’t confirm the event change. Check Discord before retrying." }, 503);
  }
}
