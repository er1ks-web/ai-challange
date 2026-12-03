import { headers } from "next/headers";
import Avatar from "@/components/Avatar";
import { getWindow } from "@/lib/challenge";
import { timeAgo } from "@/lib/format";
import { igConfigured } from "@/lib/platforms/instagram";
import { ttConfigured } from "@/lib/platforms/tiktok";
import { ytConfigured } from "@/lib/platforms/youtube";
import { getSettings } from "@/lib/settings";
import { getSetupStatuses } from "@/lib/setup";
import { appUrl, redirectUri } from "@/lib/url";
import {
  clearSampleData,
  loadSampleData,
  resetChallenge,
  resetPlayer,
  resetWeights,
  saveChallenge,
  saveWeights,
  startNow,
  syncNow,
} from "../actions";

import { requireMe } from "@/lib/me";
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  await requireMe();
  const s = await getSettings();
  const real = getWindow({ ...s, demoStart: null });
  const statuses = await getSetupStatuses();
  const base = appUrl(await headers());
  const env = {
    core: !!process.env.SESSION_SECRET && !!process.env.APP_URL,
    db: !!process.env.DATABASE_URL,
    youtube: ytConfigured(),
    instagram: igConfigured(),
    tiktok: ttConfigured(),
  };
  const fmt = (d: Date) => d.toLocaleString("en-GB", { timeZone: s.timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Admin</h1>
          <p>Site setup and challenge controls. Players set up their own profiles on <a href="/setup">My setup</a>.</p>
        </div>
      </div>
      {msg && <div className="flash">{msg}</div>}

      <section className="card card-pad">
        <h2>Challenge</h2>
        <p className="sub">
          {!real.start && "Not started. It starts automatically when both players have finished their setup."}
          {real.started && !real.finished && `Running: day ${real.dayIndex} of ${real.durationDays}. Started ${fmt(real.start!)}, ends ${fmt(real.end!)}.`}
          {real.finished && `Finished ${fmt(real.end!)}. Numbers are frozen.`}
        </p>
        {statuses.map((st) => (
          <div key={st.participant.id} className="waiting-row">
            <Avatar name={st.profile ? st.participant.name : String(st.participant.slot)} color={st.participant.color} src={st.profile ? st.participant.avatar_url : null} size={36} />
            <div>
              <div style={{ fontWeight: 600 }}>{st.profile ? st.participant.name : `Player ${st.participant.slot}`}</div>
              <div className="mini-steps">
                <span className={st.profile ? "on" : ""}>Profile</span>
                <span className={st.accounts ? "on" : ""}>Accounts</span>
                <span className={st.connected ? "on" : ""}>Connected {st.connectedCount}/3</span>
                <span className={st.ready ? "on" : ""}>Ready</span>
              </div>
            </div>
            <form action={resetPlayer}>
              <input type="hidden" name="participant" value={st.participant.id} />
              <button className="btn sm danger" title="Clears this player's profile and connected accounts">Reset player</button>
            </form>
          </div>
        ))}
        <div className="btn-row" style={{ marginTop: 14 }}>
          {!real.start && <form action={startNow}><button className="btn">Start now without waiting</button></form>}
          {real.start && <form action={resetChallenge}><button className="btn danger">Reset challenge</button></form>}
        </div>
      </section>

      <section className="card card-pad">
        <h2>Site setup</h2>
        <p className="sub">One-time setup by whoever hosts the site. Add the values as Variables in Railway; the full steps are in the README.</p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>What</th><th style={{ textAlign: "left" }}>How</th><th>Status</th></tr></thead>
            <tbody>
              <tr>
                <td>Basics</td>
                <td style={{ textAlign: "left" }} className="muted"><code>APP_PASSWORD</code>, <code>SESSION_SECRET</code>, <code>APP_URL</code></td>
                <td><Env ok={env.core} /></td>
              </tr>
              <tr>
                <td>Database</td>
                <td style={{ textAlign: "left" }} className="muted">Railway Postgres → <code>DATABASE_URL</code></td>
                <td><Env ok={env.db} label={env.db ? "Postgres" : "Local only"} /></td>
              </tr>
              <tr>
                <td>YouTube</td>
                <td style={{ textAlign: "left" }} className="muted">Google Cloud → enable YouTube Data API v3 → API key → <code>YOUTUBE_API_KEY</code></td>
                <td><Env ok={env.youtube} /></td>
              </tr>
              <tr>
                <td>Instagram</td>
                <td style={{ textAlign: "left" }} className="muted">
                  Meta app (Instagram API, Unified login): App ID and secret from App settings → Basic → <code>INSTAGRAM_APP_ID</code>, <code>INSTAGRAM_APP_SECRET</code>; configuration ID → <code>INSTAGRAM_CONFIG_ID</code>. Redirect URL <code>{redirectUri(base, "instagram")}</code>. Add both players as Instagram testers.
                </td>
                <td><Env ok={env.instagram} /></td>
              </tr>
              <tr>
                <td>TikTok</td>
                <td style={{ textAlign: "left" }} className="muted">
                  TikTok developer app (Login Kit + Display API) → <code>TIKTOK_CLIENT_KEY</code>, <code>TIKTOK_CLIENT_SECRET</code>. Redirect URL <code>{redirectUri(base, "tiktok")}</code>. Add both players as sandbox users.
                </td>
                <td><Env ok={env.tiktok} /></td>
              </tr>
            </tbody>
          </table>
        </div>
        {!base.startsWith("https://") && (
          <p className="faint small" style={{ marginTop: 12 }}>Running locally: Instagram and TikTok only accept https redirect URLs, so connect those on the live Railway site.</p>
        )}
      </section>

      <section className="card card-pad">
        <h2>Challenge settings</h2>
        <form action={saveChallenge} className="stack" style={{ gap: 12 }}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="durationDays">Length (days)</label>
              <input id="durationDays" name="durationDays" type="number" min={1} max={365} className="input" defaultValue={s.durationDays} />
            </div>
            <div className="field">
              <label htmlFor="timezone">Time zone</label>
              <input id="timezone" name="timezone" className="input" defaultValue={s.timezone} />
            </div>
            <div className="field">
              <label htmlFor="syncIntervalHours">Update every (hours)</label>
              <input id="syncIntervalHours" name="syncIntervalHours" type="number" min={1} max={24} step={0.5} className="input" defaultValue={s.syncIntervalHours} />
            </div>
          </div>
          <div><button className="btn">Save</button></div>
        </form>
      </section>

      <section className="card card-pad">
        <h2>Points</h2>
        <p className="sub">How many points each action is worth. Changing these recalculates the whole challenge.</p>
        <form action={saveWeights} className="stack" style={{ gap: 12 }}>
          <div className="form-row">
            {(
              [
                ["view", "Per view"],
                ["like", "Per like"],
                ["comment", "Per comment"],
                ["follower", "Per new follower"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="field">
                <label htmlFor={k}>{label}</label>
                <input id={k} name={k} type="number" min={0} step="any" className="input" defaultValue={s.weights[k]} />
              </div>
            ))}
          </div>
          <div className="btn-row">
            <button className="btn">Save points</button>
            <button className="btn" formAction={resetWeights}>Reset to Balanced (1 / 5 / 20 / 100)</button>
          </div>
        </form>
      </section>

      <div className="grid grid-2">
        <section className="card card-pad">
          <h2>Updates</h2>
          <p className="sub">
            Last update {timeAgo(s.lastSyncAt)}
            {s.lastSyncSummary ? `: ${s.lastSyncSummary}` : ""}. Runs automatically every {s.syncIntervalHours} h.
          </p>
          <form action={syncNow}>
            <input type="hidden" name="back" value="/admin" />
            <button className="btn">Update all accounts now</button>
          </form>
        </section>

        {!real.start && (
          <section className="card card-pad">
            <h2>Sample data</h2>
            <p className="sub">
              {s.demoStart ? "Sample data is showing on the leaderboard. It's cleared automatically when the challenge starts." : "No sample data."}
            </p>
            <div className="btn-row">
              <form action={loadSampleData}><button className="btn">{s.demoStart ? "Regenerate" : "Load"} sample data</button></form>
              {s.demoStart && <form action={clearSampleData}><button className="btn danger">Clear sample data</button></form>}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Env({ ok, label }: { ok: boolean; label?: string }) {
  return (
    <span className={`status ${ok ? "ok" : "off"}`}>
      <span className="dot" />
      {label ?? (ok ? "Set" : "Missing")}
    </span>
  );
}
