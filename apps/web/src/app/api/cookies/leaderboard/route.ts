import { randomUUID } from "node:crypto";
import { getBotConfig } from "@/lib/config";
import { getSession } from "@/lib/session";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await getSession();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401, headers });
  try {
    const { origin, secret } = getBotConfig();
    const result = await fetch(origin + "/cookies/leaderboard", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { authorization: "Bearer " + secret, "x-host-id": user.userId, "x-request-id": randomUUID() },
    });
    if (!result.ok) throw Error("Leaderboard unavailable");
    return Response.json(await result.json(), { headers });
  } catch {
    return Response.json({ error: "The leaderboard is temporarily unavailable." }, { status: 503, headers });
  }
}
