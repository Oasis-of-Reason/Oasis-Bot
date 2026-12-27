import { NextResponse } from "next/server";
import { getCalendarEvents } from "@oasis/database";
import { getSession } from "@/lib/session";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const identity = await getSession();
    if (!identity) return NextResponse.json({ error: "Please sign in again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const mine = new URL(request.url).searchParams.get("mine") === "1";
    const events = await getCalendarEvents(getConfig().guildId, new Date(), identity.userId, mine);
    return NextResponse.json({ events, updatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "The calendar is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
