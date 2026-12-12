import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@oasis/database";
import { getConfig, cookieNames } from "@/lib/config";
import { hashToken, isSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  const config = getConfig();
  if (!isSameOrigin(request.headers.get("origin"), config.appUrl)) return new NextResponse("Forbidden", { status: 403 });
  const name = cookieNames().session; const token = request.cookies.get(name)?.value;
  if (token) await prisma.webSession.deleteMany({ where: { id: hashToken(token) } });
  const response = NextResponse.redirect(config.appUrl, 303);
  response.cookies.set(name, "", { httpOnly: true, secure: config.secure, sameSite: "lax", path: "/", maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
