import { canHost } from "@oasis/shared";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/session";
import { isSameOrigin } from "@/lib/security";
import { getBotConfig, getPublicOrigin } from "@/lib/config";

type Context = { params: Promise<{ id: string }> };
const reply = (data: object, status: number) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

async function attendance(request: Request, context: Context) {
  const { id } = await context.params;
  const params = new URL(request.url).searchParams;
  const action = request.method === "GET" ? (params.get("preview") === "1" ? "preview" : "details") : params.get("action");
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) return reply({ error: "Event not found." }, 404);
  if (request.method !== "GET" && (!isSameOrigin(request.headers.get("origin"), getPublicOrigin())
    || (action !== "join" && action !== "withdraw"))) return reply({ error: "Invalid request." }, 403);
  const user = await getSession();
  if (!user) return reply({ error: "Please sign in again." }, 401);
  if (action === "preview" && !canHost(user.role)) return reply({ error: "Event Host access required." }, 403);
  try {
    const { origin, secret } = getBotConfig();
    const response = await fetch(origin + "/attendance/" + id + "/" + action, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60000),
      headers: { "x-host-id": user.userId, "x-request-id": randomUUID(), authorization: "Bearer " + secret },
    });
    return reply(await response.json(), response.status);
  } catch {
    return reply({ error: "Couldn’t reach the bot. Reopen this event to check your status." }, 503);
  }
}

export { attendance as GET, attendance as POST };
