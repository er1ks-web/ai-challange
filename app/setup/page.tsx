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
import { connectYouTube, disconnect, saveProfile, setAccountsDone, setReady, switchPlayer, syncOne } from "../actions";

export const dynamic = "force-dynamic";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string; ok?: string }> }) {
  const { msg, error, ok } = await searchParams;
  const me = await requireMe();
  const statuses = await getSetupStatuses();
  const mine = statuses.find((s) => s.participant.id === me.id)!;
  const other = statuses.find((s) => s.participant.id !== me.id)!;
  const conns = await q("select * from connections where participant_id=$1", [me.id]);
  const settings = await getSettings();
  const win = getWindow({ ...settings, demoStart: null });
  const configured: Record<Platform, boolean> = { tiktok: ttConfigured(), instagram: igConfigured(), youtube: ytConfigured() };

  const steps = [mine.profile, mine.accounts, mine.connected, mine.ready];
  const active = steps.findIndex((d) => !d); // -1 = all done
  const otherName = other.profile ? other.participant.name : `Player ${other.participant.slot}`;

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
                : `4 quick steps. The challenge starts automatically when you and ${otherName} have both finished.`}
            </p>
          </div>
        </div>
        <form action={switchPlayer}>
          <button className="btn sm">Not {mine.profile ? me.name : `Player ${me.slot}`}? Switch</button>
        </form>
      </div>

      {msg && <div className="flash">{msg}</div>}
      {ok && <div className="flash">{ok} connected.</div>}
      {error && <div className="flash error">{error}</div>}

      {!win.started && (
        <div className="progress-strip card">
          {[mine, other].map((s) => (
            <div key={s.participant.id} className="ps-row">
              <Avatar name={s.profile ? s.participant.name : String(s.participant.slot)} color={s.participant.color} src={s.profile ? s.participant.avatar_url : null} size={28} />
              <span className="ps-name">{s === mine ? "You" : otherName}</span>
              <div className="ps-bar" aria-label={`${s.stepsDone} of 4 steps done`}>
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={i < s.stepsDone ? "on" : ""} />
                ))}
              </div>
              <span className="faint small tnum">{s.ready ? "Ready" : `${s.stepsDone}/4`}</span>
            </div>
          ))}
        </div>
      )}

      <Step n={1} title="Your profile" done={mine.profile} active={active === 0}
        summary={<span className="muted">{me.name}</span>}>
        <p className="sub">Pick your AI influencer's name, a photo and your colour on the leaderboard.</p>
        <ProfileForm
          action={saveProfile}
          name={me.name}
          color={me.color}
          avatarUrl={me.avatar_url}
          colors={PLAYER_COLORS}
          takenColor={other.participant.claimed_at ? other.participant.color : null}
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

      <Step n={3} title="Connect your accounts" done={mine.connected} active={active === 2}
        summary={<span className="muted">All 3 connected</span>}>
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
          Instagram: log in with your influencer's Instagram account (it must be a Creator account). If it says the app isn&apos;t available, ask the site admin to add you as a tester.
        </p>
      </Step>

      <Step n={4} title="Get ready for the challenge" done={mine.ready} active={active === 3}
        summary={<span className="muted">{win.started ? "Challenge running" : `Waiting for ${otherName}`}</span>}>
        <p className="sub">What you&apos;ll need to post every day for {settings.durationDays} days.</p>
        <ul className="howto">
          <li><strong>A consistent face:</strong> an AI image tool that can reuse the same character. Make 20–30 reference images of your influencer.</li>
          <li><strong>Video:</strong> an AI image-to-video tool to turn those images into short clips.</li>
          <li><strong>Voice:</strong> an AI voice tool, if your influencer talks.</li>
          <li><strong>Editing:</strong> a phone editor with auto-captions for 9:16 videos.</li>
          <li><strong>A head start:</strong> have your first 3–5 posts ready before you press Ready.</li>
        </ul>
        <div className="rules">
          <strong>Rules</strong>
          <span>Only posts published after the start count · no buying views, followers or bots · no paid ads · turn on the AI-generated label when posting.</span>
        </div>
        <p className="faint small">Points: 1 per view, {settings.weights.like} per like, {settings.weights.comment} per comment, {settings.weights.follower} per new follower.</p>
        {win.started ? (
          <Link href="/" className="btn primary">Go to the leaderboard</Link>
        ) : (
          <form action={setReady} className="btn-row">
            <input type="hidden" name="value" value={mine.ready ? "false" : "true"} />
            <button className={`btn ${mine.ready ? "" : "primary"}`} disabled={!mine.ready && active !== 3}>
              {mine.ready ? "I'm not ready after all" : "I'm ready, start when we both are"}
            </button>
            {!mine.ready && active !== 3 && <span className="faint small">Finish steps 1–3 first.</span>}
            {mine.ready && <span className="muted small">{other.ready ? "Starting…" : `Waiting for ${otherName} (${other.stepsDone}/4).`}</span>}
          </form>
        )}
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
