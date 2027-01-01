import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCookieStanding } from "@oasis/database";
import { getSession } from "@/lib/session";
import { getBotConfig, getConfig, getPublicOrigin } from "@/lib/config";
import { isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!isSameOrigin(request.headers.get("origin"), getPublicOrigin())) return Response.json({}, { status: 403, headers });
  const user = await getSession();
  if (!user) return Response.json({}, { status: 401, headers });
  try {
    const { origin, secret } = getBotConfig();
    const result = await fetch(origin + "/cookies/daily", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { authorization: "Bearer " + secret, "x-host-id": user.userId, "x-request-id": randomUUID() },
    });
    if (!result.ok) throw Error("Claim unavailable");
    return Response.json(await result.json(), { headers });
  } catch {
    return Response.json({}, { status: 503, headers });
  }
}

export async function GET() {
  try {
    const identity = await getSession();
    if (!identity) return NextResponse.json({ error: "Please sign in again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ ...await getCookieStanding(getConfig().guildId, identity.userId), updatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Your balance is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
