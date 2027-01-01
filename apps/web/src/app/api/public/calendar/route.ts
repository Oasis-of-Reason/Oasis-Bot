import { getCalendarEvents } from "@oasis/database";
import { getConfig } from "@/lib/config";
import { publicCalendarEvent } from "@/lib/public-calendar";

export const dynamic = "force-dynamic";

// Players entering a world together can share one in-flight query per server.
let cached: { expires: number; body: Promise<string> } | undefined;

async function calendar(now: Date) {
  const events = await getCalendarEvents(getConfig().guildId, now);
  return JSON.stringify({ events: events.map(publicCalendarEvent), updatedAt: now.toISOString() });
}

export async function GET() {
  const now = new Date();
  if (!cached || cached.expires <= now.getTime()) {
    cached = { expires: now.getTime() + 30000, body: calendar(now) };
  }
  const current = cached;
  try {
    return new Response(await current.body, { headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=" + Math.max(0, Math.floor((current.expires - Date.now()) / 1000)),
      "Access-Control-Allow-Origin": "*",
    } });
  } catch {
    if (cached === current) cached = undefined;
    return Response.json({ error: "Calendar temporarily unavailable." }, {
      status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" },
    });
  }
}
