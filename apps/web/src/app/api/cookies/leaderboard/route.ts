import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getSession } from "@/lib/session";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await getSession();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401, headers });
  try {
    const key = readFileSync(process.env.DRAFT_KEY_FILE!, "utf8").trim();
    const result = await fetch("http://bot:3210/cookies/leaderboard", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { authorization: "Bearer " + key, "x-host-id": user.userId, "x-request-id": randomUUID() },
    });
    if (!result.ok) throw Error("Leaderboard unavailable");
    return Response.json(await result.json(), { headers });
  } catch {
    return Response.json({ error: "The leaderboard is temporarily unavailable." }, { status: 503, headers });
  }
}
