import { NextResponse } from "next/server";
import { beginOAuth } from "@/lib/discord";
import { getConfig, getPublicOrigin, cookieNames } from "@/lib/config";
import { encrypt } from "@/lib/security";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const config = getConfig();
    const { state, verifier, url } = await beginOAuth();
    const response = NextResponse.redirect(url);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(cookieNames().oauth, encrypt(JSON.stringify({ state, verifier, createdAt: Date.now() }), config.key, "oauth"), {
      httpOnly: true, secure: config.secure, sameSite: "lax", path: "/", maxAge: 600,
    });
    return response;
  } catch {
    try { return NextResponse.redirect(new URL("/?notice=unconfigured", getPublicOrigin())); }
    catch { return new NextResponse("Sign-in is not configured. Please try again later.", { status: 503 }); }
  }
}
