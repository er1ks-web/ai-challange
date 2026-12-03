import { NextResponse, type NextRequest } from "next/server";
import { syncAll } from "@/lib/sync";

export const dynamic = "force-dynamic";

/** Optional: lets an outside cron trigger a sync. /api/cron/sync?key=CRON_SECRET */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = req.nextUrl.searchParams.get("key") ?? req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secret || given !== secret) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ summary: await syncAll() });
}
