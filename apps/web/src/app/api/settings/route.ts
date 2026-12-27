import { getSession } from "@/lib/session";
import { getPublicOrigin } from "@/lib/config";
import { isSameOrigin } from "@/lib/security";
import { parseChanges } from "@/lib/preferences";
import { saveSettings } from "@/lib/bot-settings";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  try {
    if (!isSameOrigin(request.headers.get("origin"), getPublicOrigin())) return json({ error: "Forbidden" }, 403);
    const identity = await getSession();
    if (!identity) return json({ error: "Please sign in again." }, 401);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return json({ error: "Expected JSON." }, 415);
    }
    const changes = parseChanges(await request.json().catch(() => null));
    if (!changes) return json({ error: "Invalid notification settings." }, 400);
    return json(await saveSettings(identity.userId, changes));
  } catch {
    return json({ error: "Unable to save settings. Please try again." }, 503);
  }
}
