import { randomUUID } from "node:crypto";
import { canViewTeam, serviceInfo } from "@oasis/shared";
import { getSession } from "@/lib/session";
import { getBotConfig, getPublicOrigin } from "@/lib/config";
import { isSameOrigin } from "@/lib/security";

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function adminRequest(request: Request) {
  const login = request.method === "POST";
  if (login && !isSameOrigin(request.headers.get("origin"), getPublicOrigin())) return json({ error: "Forbidden" }, 403);
  const user = await getSession();
  if (!user) return json({ error: "Sign in again." }, 401);
  if (!canViewTeam(user.role)) return json({ error: "Team access required." }, 403);
  if (login && user.role !== "Admin") return json({ error: "Admin role required." }, 403);
  let code: string | undefined;
  if (login) {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return json({ error: "Invalid request." }, 415);
    const input = await request.json().catch(() => null);
    if (typeof input?.code !== "string" || !/^(?:\d{6})?$/.test(input.code)) return json({ error: "Invalid code." }, 400);
    code = input.code;
  }
  const web = serviceInfo();
  try {
    const { origin, secret } = getBotConfig();
    const result = await fetch(origin + (login ? "/admin/vrchat" : "/admin/health"), {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(login ? 24000 : 12000),
      headers: { authorization: "Bearer " + secret, "x-host-id": user.userId, "x-request-id": randomUUID() },
      body: code,
    });
    if (result.status === 403) return json({ error: "Couldn’t verify access with the bot." }, 403);
    const data = await result.json();
    if (login) {
      if (!result.ok) return json({ error: data.error || "Login failed." }, result.status);
      return json(data.connected ? { connected: true } : { method: data.method });
    }
    return json({ web, bot: result.ok ? data : null });
  } catch {
    return login ? json({ error: "Couldn’t reach the bot. Refresh to check the session." }, 503) : json({ web, bot: null });
  }
}

export { adminRequest as GET, adminRequest as POST };
