import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/session";
import { getBotConfig, getPublicOrigin } from "@/lib/config";
import { isSameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  const fail = (status: number, error: string) => Response.json({ error }, { status });
  if (!isSameOrigin(request.headers.get("origin"), getPublicOrigin())) return fail(403, "Forbidden");
  const identity = await getSession();
  if (!identity) return fail(401, "Please sign in again.");
  const expires = request.headers.get("x-premium-expiry") ?? "";
  if (!/^\d{1,15}$/.test(expires)) return fail(400, "Refresh to check your subscription.");
  try {
    const { origin, secret } = getBotConfig();
    const response = await fetch(origin + "/premium/" + expires, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { authorization: "Bearer " + secret, "x-host-id": identity.userId, "x-request-id": randomUUID() },
    });
    const result = await response.json();
    if (!response.ok && !result.error) return fail(503, "Oasis Premium is temporarily unavailable.");
    return Response.json(result, { status: response.status, headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return fail(503, "Couldn’t confirm your purchase. Refresh to check your subscription.");
  }
}
