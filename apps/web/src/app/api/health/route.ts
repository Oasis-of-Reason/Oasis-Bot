import { NextResponse } from "next/server";
import { prisma } from "@oasis/database";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    getConfig();
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ready" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
