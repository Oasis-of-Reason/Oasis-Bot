import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieNames } from "./config";
import { getSessionForToken } from "./session-store";
import type { Identity } from "./discord";

export { createSession, SESSION_SECONDS } from "./session-store";
export const getSession = cache(async () => getSessionForToken((await cookies()).get(cookieNames().session)?.value));
export async function requireSession(): Promise<Identity> {
  const identity = await getSession();
  if (!identity) redirect("/?notice=sign-in");
  return identity;
}
