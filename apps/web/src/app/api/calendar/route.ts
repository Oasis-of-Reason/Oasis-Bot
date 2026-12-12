import { NextResponse } from "next/server";
import { getCalendarEvents } from "@oasis/database";
import { getSession } from "@/lib/session";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    if (!await getSession()) return NextResponse.json({ error: "Please sign in again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const events = await getCalendarEvents(getConfig().guildId);
    return NextResponse.json({ events, updatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "The calendar is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
