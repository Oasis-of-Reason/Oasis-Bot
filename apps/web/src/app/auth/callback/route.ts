import { NextResponse, type NextRequest } from "next/server";
import { getConfig, getPublicOrigin, cookieNames } from "@/lib/config";
import { hashToken } from "@/lib/security";
import { readOAuthFlow, OAuthFlowError, safeOAuthDiagnostic, type LoginStage } from "@/lib/oauth-flow";
import { exchangeCode, fetchIdentity, MembershipDenied } from "@/lib/discord";
import { createSession, SESSION_SECONDS } from "@/lib/session";
import { prisma } from "@oasis/database";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const names = cookieNames();
  let response: NextResponse;
  let stage: LoginStage = "configuration";
  try {
    const config = getConfig(); const params = request.nextUrl.searchParams;
    stage = "flow";
    const encrypted = request.cookies.get(names.oauth)?.value;
    const state = params.get("state"); const code = params.get("code");
    const flow = readOAuthFlow(encrypted, state, config.key);
    if (params.has("error")) {
      response = NextResponse.redirect(`${config.appUrl}/?notice=cancelled`);
    } else {
      if (!code || (params.has("iss") && params.get("iss") !== "https://discord.com")) throw new Error("Invalid callback");
      stage = "token_exchange";
      const tokens = await exchangeCode(request.nextUrl, flow.state, flow.verifier);
      stage = "membership";
      const identity = await fetchIdentity(tokens.accessToken());
      stage = "session";
      const session = await createSession(identity, tokens);
      // Rotate an existing session instead of leaving it usable after re-login.
      const oldToken = request.cookies.get(names.session)?.value;
      if (oldToken) await prisma.webSession.deleteMany({ where: { id: hashToken(oldToken) } });
      response = NextResponse.redirect(`${config.appUrl}/dashboard`);
      response.cookies.set(names.session, session.token, { httpOnly: true, secure: config.secure, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS, expires: session.expiresAt });
    }
  } catch (error) {
    console.warn("Discord sign-in failed", safeOAuthDiagnostic(error, stage));
    const notice = error instanceof MembershipDenied ? "membership" : error instanceof OAuthFlowError ? "login-expired" : "login-failed";
    try { response = NextResponse.redirect(new URL(`/?notice=${notice}`, getPublicOrigin())); }
    catch { return new NextResponse("Sign-in is not configured. Please try again later.", { status: 503 }); }
  }
  response.cookies.set(names.oauth, "", { httpOnly: true, secure: names.oauth.startsWith("__Host-"), sameSite: "lax", path: "/", maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
