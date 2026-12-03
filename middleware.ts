import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "./lib/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // TikTok "Verify URL properties": serve the signature file it asks for.
  // Paste the file contents into the TIKTOK_VERIFY variable; any /tiktok….txt name works.
  if (/^\/tiktok[\w-]*\.txt$/.test(pathname) && process.env.TIKTOK_VERIFY) {
    return new NextResponse(process.env.TIKTOK_VERIFY.trim(), { headers: { "content-type": "text/plain" } });
  }
  if (
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/cron") ||
    pathname === "/terms" ||
    pathname === "/privacy"
  )
    return NextResponse.next();

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && process.env.APP_PASSWORD && safeEqual(cookie, await sessionToken())) {
    // Logged in: everyone first says which player they are.
    if (!req.cookies.get("aic_player")?.value && !pathname.startsWith("/welcome") && !pathname.startsWith("/api/")) {
      const url = req.nextUrl.clone();
      url.pathname = "/welcome";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
