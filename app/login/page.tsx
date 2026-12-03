import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, safeEqual, sessionToken } from "@/lib/session";

export const dynamic = "force-dynamic";

async function login(f: FormData) {
  "use server";
  const next = String(f.get("next") ?? "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const expected = process.env.APP_PASSWORD;
  if (!expected) redirect("/login?e=unset");
  const given = String(f.get("password") ?? "");
  if (!safeEqual(given, expected)) redirect(`/login?e=wrong&next=${encodeURIComponent(safeNext)}`);
  (await cookies()).set(SESSION_COOKIE, await sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !(process.env.APP_URL ?? "").startsWith("http://"),
    maxAge: 60 * 60 * 24 * 60,
    path: "/",
  });
  redirect(safeNext);
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string; next?: string }> }) {
  const { e, next } = await searchParams;
  return (
    <div className="login-wrap">
      <form action={login} className="card login">
        <span className="brand-mark" style={{ display: "block", width: 32, height: 32, borderRadius: 9 }} aria-hidden="true" />
        <h1>AI Influencer Challenge</h1>
        <p className="muted" style={{ margin: "0 0 18px" }}>Enter the password to see the leaderboard.</p>
        {e === "wrong" && <div className="flash error">Wrong password.</div>}
        {e === "unset" && <div className="flash error">APP_PASSWORD is not set on the server yet.</div>}
        <input type="hidden" name="next" value={next ?? "/"} />
        <div className="field" style={{ marginBottom: 14 }}>
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" className="input" autoFocus autoComplete="current-password" required />
        </div>
        <button className="btn primary" style={{ width: "100%" }}>Log in</button>
      </form>
    </div>
  );
}
