import Link from "next/link";
import Avatar from "@/components/Avatar";
import ProfileForm from "@/components/ProfileForm";
import { getWindow } from "@/lib/challenge";
import { PLAYER_COLORS } from "@/lib/colors";
import { q } from "@/lib/db";
import { compact, timeAgo } from "@/lib/format";
import { requireMe } from "@/lib/me";
import { igConfigured } from "@/lib/platforms/instagram";
import { PLATFORMS, PLATFORM_LABEL, type Platform } from "@/lib/platforms/meta";
import { ttConfigured } from "@/lib/platforms/tiktok";
import { ytConfigured } from "@/lib/platforms/youtube";
import { getSettings } from "@/lib/settings";
import { getSetupStatuses } from "@/lib/setup";
import { dateToZonedLocal } from "@/lib/time";
import { connectYouTube, disconnect, saveProfile, setAccountsDone, setStart, syncOne } from "../actions";

export const dynamic = "force-dynamic";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string; ok?: string }> }) {
  const { msg, error, ok } = await searchParams;
  const me = await requireMe();
  const statuses = await getSetupStatuses();
  const mine = statuses.find((s) => s.participant.id === me.id)!;
  const conns = await q("select * from connections where participant_id=$1", [me.id]);
  const settings = await getSettings();
  const win = getWindow({ ...settings, demoStart: null });
  const configured: Record<Platform, boolean> = { tiktok: ttConfigured(), instagram: igConfigured(), youtube: ytConfigured() };

  const steps = [mine.profile, mine.accounts, mine.connectedCount > 0, !!win.start];
  const active = steps.findIndex((d) => !d); // -1 = all done
  const startValue = dateToZonedLocal(win.start ?? new Date(), settings.timezone);
  const fmt = (d: Date) => d.toLocaleString("en-GB", { timeZone: settings.timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="stack setup">
      <div className="page-head">
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <Avatar name={mine.profile ? me.name : String(me.slot)} color={me.color} src={me.avatar_url} size={52} />
          <div>
            <h1>{mine.profile ? `Hi, ${me.name}` : "Set up your player"}</h1>
            <p>
              {win.started
                ? "The challenge is running. You can still edit your profile and accounts here."
                : `Set up your AI influencer and pick when your ${settings.durationDays}-day challenge starts.`}
            </p>
          </div>
        </div>
      </div>

      {msg && <div className="flash">{msg}</div>}
      {ok && <div className="flash">{ok} connected.</div>}
      {error && <div className="flash error">{error}</div>}

      <Step n={1} title="Your profile" done={mine.profile} active={active === 0}
        summary={<span className="muted">{me.name}</span>}>
        <p className="sub">Pick your AI influencer's name, a photo and a colour for the charts.</p>
        <ProfileForm
          action={saveProfile}
          name={me.name}
          color={me.color}
          avatarUrl={me.avatar_url}
          colors={PLAYER_COLORS}
          takenColor={null}
          done={mine.profile}
        />
      </Step>

      <Step n={2} title="Create your accounts" done={mine.accounts} active={active === 1}
        summary={<span className="muted">TikTok, Instagram and YouTube created</span>}>
        <p className="sub">Make one account per platform for your AI influencer. Use the same name everywhere if you can.</p>
        <ol className="howto">
          <li><strong>Email:</strong> make a new email address just for your influencer. It's easier to keep everything separate.</li>
          <li><strong>TikTok:</strong> download the app and sign up with that email.</li>
          <li><strong>Instagram:</strong> sign up, then switch to a <em>Creator</em> account: Profile → ☰ → Settings → <em>Account type and tools</em> → <em>Switch to professional account</em> → Creator. This is needed so the site can read your views.</li>
          <li><strong>YouTube:</strong> sign in with the email, open your profile picture → <em>Create a channel</em>, pick the name and note your <em>@handle</em>.</li>
          <li><strong>Profile:</strong> add your influencer's photo and a short bio on each.</li>
        </ol>
        <form action={setAccountsDone}>
          <input type="hidden" name="value" value={mine.accounts ? "false" : "true"} />
          <button className={`btn ${mine.accounts ? "" : "primary"}`}>{mine.accounts ? "Mark as not done" : "I've created all 3 accounts"}</button>
        </form>
      </Step>

      <Step n={3} title="Connect your accounts" done={mine.connectedCount > 0} active={active === 2}
        summary={<span className="muted">{mine.connectedCount} of 3 connected</span>}>
        <p className="sub">Log in once on each platform so your views update automatically. Only you see this.</p>
        {PLATFORMS.map((pl) => {
          const c = conns.find((x) => x.platform === pl);
          return (
            <div key={pl} className="conn">
              <div className="plat-name">{PLATFORM_LABEL[pl]}</div>
              <div className="detail">
                {c ? (
                  <>
                    <span className={`status ${c.status === "error" ? "err" : "ok"}`}>
                      <span className="dot" />
                      {c.handle}
                      {c.followers !== null && <span className="muted"> · {compact(Number(c.followers))} followers</span>}
                    </span>
                    <div className="faint small">Updated {timeAgo(c.last_synced_at)}</div>
                    {c.last_error && <div className="err-text">{c.last_error}</div>}
                  </>
                ) : !configured[pl] ? (
                  <span className="status off"><span className="dot" />Waiting for the site admin to switch on {PLATFORM_LABEL[pl]}</span>
                ) : pl === "youtube" ? (
                  <form action={connectYouTube} className="btn-row">
                    <input name="channel" className="input" placeholder="@yourhandle or channel link" required style={{ flex: 1, minWidth: 160 }} />
                    <button className="btn sm primary">Connect</button>
                  </form>
                ) : (
                  <span className="status off"><span className="dot" />Not connected</span>
                )}
              </div>
              <div className="btn-row">
                {c && (
                  <form action={syncOne}>
                    <input type="hidden" name="connection" value={c.id} />
                    <button className="btn sm">Update</button>
                  </form>
                )}
                {pl !== "youtube" && configured[pl] && (
                  <a className={`btn sm ${c ? "" : "primary"}`} href={`/api/connect/${pl}`}>
                    {c ? "Reconnect" : `Log in with ${PLATFORM_LABEL[pl]}`}
                  </a>
                )}
                {c && (
                  <form action={disconnect}>
                    <input type="hidden" name="platform" value={pl} />
                    <button className="btn sm danger">Remove</button>
                  </form>
                )}
              </div>
            </div>
          );
        })}
        <p className="faint small" style={{ marginTop: 8 }}>
          Instagram: log in with your influencer's Instagram account (it must be a Creator account). If it says the app isn&apos;t available, add the account as an Instagram Tester in the Meta app first. Connected accounts stay connected, even if you reset the challenge.
        </p>
      </Step>

      <Step n={4} title="Start your challenge" done={!!win.start} active={active === 3}
        summary={<span className="muted">{win.start ? `Started ${fmt(win.start)}` : "Not started"}</span>}>
        <p className="sub">
          Pick when your {settings.durationDays} days started. It can be in the past if you&apos;re already in it: posts
          published since then are counted. The challenge ends exactly {settings.durationDays} days later.
        </p>
        <form action={setStart} className="btn-row">
          <input type="hidden" name="back" value="/setup" />
          <input name="start" type="datetime-local" className="input" defaultValue={startValue} required style={{ width: "auto" }} aria-label="Challenge start" />
          <button className="btn primary">{win.start ? "Change start date" : "Start challenge"}</button>
        </form>
        <p className="faint small">Time zone: {settings.timezone}. Starting follower counts can be typed in on the Admin page.</p>
        <ul className="howto">
          <li><strong>A consistent face:</strong> an AI image tool that can reuse the same character. Make 20–30 reference images of your influencer.</li>
          <li><strong>Video:</strong> an AI image-to-video tool to turn those images into short clips.</li>
          <li><strong>Voice:</strong> an AI voice tool, if your influencer talks.</li>
          <li><strong>Editing:</strong> a phone editor with auto-captions for 9:16 videos.</li>
        </ul>
        <div className="rules">
          <strong>Rules</strong>
          <span>Only posts published after the start count · no buying views, followers or bots · no paid ads · turn on the AI-generated label when posting.</span>
        </div>
        <p className="faint small">Points: {settings.weights.view} per view, {settings.weights.like} per like, {settings.weights.comment} per comment, {settings.weights.follower} per new follower.</p>
        {win.started && <Link href="/" className="btn">Go to the dashboard</Link>}
      </Step>
    </div>
  );
}

function Step({ n, title, done, active, summary, children }: { n: number; title: string; done: boolean; active: boolean; summary: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className={`card step ${done ? "done" : ""} ${active ? "active" : ""}`} open={active || undefined}>
      <summary>
        <span className={`step-num ${done ? "on" : ""}`}>
          {done ? (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          ) : n}
        </span>
        <span className="step-title">{title}</span>
        {done && <span className="step-summary small">{summary}</span>}
        <span className="step-toggle faint small">{done ? "Edit" : ""}</span>
      </summary>
      <div className="step-body">{children}</div>
    </details>
  );
}
