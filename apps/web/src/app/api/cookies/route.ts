import { NextResponse } from "next/server";
import { getCookieBalance } from "@oasis/database";
import { getSession } from "@/lib/session";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const identity = await getSession();
    if (!identity) return NextResponse.json({ error: "Please sign in again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ balance: await getCookieBalance(getConfig().guildId, identity.userId), updatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Your balance is temporarily unavailable. Please try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
