import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { igAuthUrl, igConfigured } from "@/lib/platforms/instagram";
import { ttAuthUrl, ttConfigured } from "@/lib/platforms/tiktok";
import { appUrl, redirectUri } from "@/lib/url";

export const dynamic = "force-dynamic";

/** Starts the OAuth login for the player using this browser: /api/connect/instagram */
export async function GET(req: NextRequest, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const participant = Number(req.cookies.get("aic_player")?.value);
  const base = appUrl(req.headers);
  if (!participant) return NextResponse.redirect(`${base}/welcome`);

  const state = `${crypto.randomBytes(16).toString("hex")}.${participant}`;
  const uri = redirectUri(base, platform);
  let target: string;
  if (platform === "instagram") {
    if (!igConfigured()) return NextResponse.redirect(`${base}/setup?error=${encodeURIComponent("Add INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET and INSTAGRAM_CONFIG_ID first")}`);
    target = igAuthUrl(uri, state);
  } else if (platform === "tiktok") {
    if (!ttConfigured()) return NextResponse.redirect(`${base}/setup?error=${encodeURIComponent("Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET first")}`);
    target = ttAuthUrl(uri, state);
  } else {
    return NextResponse.redirect(`${base}/setup?error=${encodeURIComponent("Unknown platform")}`);
  }

  const res = NextResponse.redirect(target);
  res.cookies.set("aic_oauth", `${platform}:${state}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: base.startsWith("https"),
    maxAge: 600,
    path: "/",
  });
  return res;
}
