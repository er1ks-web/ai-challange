import { NextResponse, type NextRequest } from "next/server";
import { igExchangeCode, igProfile } from "@/lib/platforms/instagram";
import { ttExchangeCode, ttProfile } from "@/lib/platforms/tiktok";
import { saveConnection, syncConnection } from "@/lib/sync";
import { appUrl, redirectUri } from "@/lib/url";
import { PLATFORM_LABEL } from "@/lib/platforms/meta";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const base = appUrl(req.headers);
  const fail = (msg: string) => {
    const res = NextResponse.redirect(`${base}/setup?error=${encodeURIComponent(msg)}`);
    res.cookies.delete("aic_oauth");
    return res;
  };

  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return fail(sp.get("error_description") || sp.get("error_reason") || sp.get("error")!);

  const code = sp.get("code");
  const state = sp.get("state");
  const saved = req.cookies.get("aic_oauth")?.value;
  if (!code || !state || saved !== `${platform}:${state}`) return fail("Login expired or was started in another browser, try again");
  const participantId = Number(state.split(".")[1]);
  if (participantId !== Number(req.cookies.get("aic_player")?.value)) return fail("Login was started by the other player, try again");
  const uri = redirectUri(base, platform);

  try {
    let id: number;
    if (platform === "instagram") {
      // Instagram sometimes appends "#_" to the code.
      const t = await igExchangeCode(code.replace(/#_$/, ""), uri);
      const profile = await igProfile(t.accessToken);
      id = await saveConnection(participantId, "instagram", profile, { accessToken: t.accessToken, expiresAt: t.expiresAt });
    } else if (platform === "tiktok") {
      const t = await ttExchangeCode(code, uri);
      const profile = await ttProfile(t.accessToken);
      id = await saveConnection(participantId, "tiktok", profile, t);
    } else {
      return fail("Unknown platform");
    }
    await syncConnection(id);
    const res = NextResponse.redirect(`${base}/setup?ok=${encodeURIComponent(PLATFORM_LABEL[platform as "tiktok"] ?? platform)}`);
    res.cookies.delete("aic_oauth");
    return res;
  } catch (err) {
    return fail(err instanceof Error ? err.message : String(err));
  }
}
