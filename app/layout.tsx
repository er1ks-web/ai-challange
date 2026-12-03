import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import "./globals.css";
import Avatar from "@/components/Avatar";
import Nav from "@/components/Nav";
import { getParticipants, type Participant } from "@/lib/challenge";
import { getMe } from "@/lib/me";
import { getSettings } from "@/lib/settings";
import { SESSION_COOKIE } from "@/lib/session";

export const metadata: Metadata = {
  title: "AI Influencer Challenge",
  description: "30-day views race between two AI influencers",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const loggedIn = !!(await cookies()).get(SESSION_COOKIE);
  let players: { id: number; name: string }[] = [];
  let demo = false;
  let me: Participant | null = null;
  if (loggedIn) {
    try {
      players = (await getParticipants()).map((p) => ({ id: p.id, name: p.profile_done ? p.name : `Player ${p.slot}` }));
      demo = !!(await getSettings()).demoStart;
      me = await getMe();
    } catch {
      // The page itself will show the database error.
    }
  }

  return (
    <html lang="en">
      <body>
        {loggedIn && (
          <header className="topbar">
            <div className="topbar-inner">
              <Link href="/" className="brand">
                <span className="brand-mark" aria-hidden="true" />
                AI Influencer Challenge
              </Link>
              {me && <Nav players={players} />}
              {me && (
                <Link href="/setup" className="me-chip" title="Your setup and profile">
                  <Avatar name={me.profile_done ? me.name : String(me.slot)} color={me.color} src={me.avatar_url} size={26} />
                  <span className="small">{me.profile_done ? me.name : `Player ${me.slot}`}</span>
                </Link>
              )}
            </div>
          </header>
        )}
        {loggedIn ? (
          <main className="container">
            {demo && me && (
              <div className="banner">
                <strong>Sample data.</strong>
                <span>These numbers are made up so you can see how the site looks. They disappear when the challenge starts.</span>
                <Link href="/setup">Finish your setup</Link>
              </div>
            )}
            {children}
          </main>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
