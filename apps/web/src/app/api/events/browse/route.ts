import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getSession } from "@/lib/session";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = params.get("page") ?? "1";
  const upcoming = params.get("upcoming") === "1";
  const filter = params.get("filter") ?? "all";
  if (!/^[1-9]\d{0,8}$/.test(page) || !["all", "discord", "vrchat", "cinema"].includes(filter)) {
    return Response.json({ error: "Invalid page or filter." }, { status: 400, headers });
  }
  const user = await getSession();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401, headers });
  try {
    const key = readFileSync(process.env.DRAFT_KEY_FILE!, "utf8").trim();
    const result = await fetch("http://bot:3210/browse/" + page + "/" + filter + (upcoming ? "/upcoming" : ""), {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { authorization: "Bearer " + key, "x-host-id": user.userId, "x-request-id": randomUUID() },
    });
    if (!result.ok) throw Error("Events unavailable");
    return Response.json(await result.json(), { headers });
  } catch {
    return Response.json({ error: "Events are temporarily unavailable. Please try again." }, { status: 503, headers });
  }
}
