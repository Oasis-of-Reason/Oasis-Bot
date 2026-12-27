import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getSession } from "@/lib/session";
import { isSameOrigin } from "@/lib/security";
import { getPublicOrigin } from "@/lib/config";

type Context = { params: Promise<{ id: string }> };
const reply = (data: object, status: number) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

async function attendance(request: Request, context: Context) {
  const { id } = await context.params;
  const action = request.method === "GET" ? "details" : new URL(request.url).searchParams.get("action");
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) return reply({ error: "Event not found." }, 404);
  if (request.method !== "GET" && (!isSameOrigin(request.headers.get("origin"), getPublicOrigin())
    || (action !== "join" && action !== "withdraw"))) return reply({ error: "Invalid request." }, 403);
  const user = await getSession();
  if (!user) return reply({ error: "Please sign in again." }, 401);
  try {
    const secret = readFileSync(process.env.DRAFT_KEY_FILE!, "utf8").trim();
    const response = await fetch("http://bot:3210/attendance/" + id + "/" + action, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60000),
      headers: { "x-host-id": user.userId, "x-request-id": randomUUID(), authorization: "Bearer " + secret },
    });
    return reply(await response.json(), response.status);
  } catch {
    return reply({ error: "Couldn’t reach the bot. Reopen this event to check your status." }, 503);
  }
}

export { attendance as GET, attendance as POST };
