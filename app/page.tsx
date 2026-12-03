import Link from "next/link";
import Avatar from "@/components/Avatar";
import Countdown from "@/components/Countdown";
import { LineChart } from "@/components/charts";
import { getStandings, type Standing } from "@/lib/challenge";
import { compact, full, signed, timeAgo } from "@/lib/format";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/platforms/meta";
import { getSetupStatuses } from "@/lib/setup";
import { syncNow } from "./actions";

import { requireMe } from "@/lib/me";
export const dynamic = "force-dynamic";

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  await requireMe();
  const { standings, window: win, days, settings } = await getStandings();
  const [a, b] = standings;
  const w = settings.weights;
  const leader = a.totals.points === b.totals.points ? null : a.totals.points > b.totals.points ? a : b;
  const gap = Math.abs(a.totals.points - b.totals.points);
  const total = a.totals.points + b.totals.points;
  const setup = settings.startAt ? null : await getSetupStatuses();

  return (
    <div className="stack">
      {msg && <div className="flash">{msg}</div>}
      <div className="page-head">
        <div>
          <h1>Leaderboard</h1>
          <p>
            {!win.started && "The challenge starts when both players finish setup."}
            {win.started && !win.finished && `Day ${win.dayIndex} of ${win.durationDays}`}
            {win.finished && "Final results"}
          </p>
        </div>
        <div className="btn-row">
          {win.started && !win.finished && win.end && (
            <span className="chip live"><Countdown to={win.end.toISOString()} /></span>
          )}
          {setup && <Link className="btn primary" href="/setup">My setup</Link>}
          <span className="chip">Updated {timeAgo(settings.lastSyncAt)}</span>
          {!win.demo && (
            <form action={syncNow} className="inline">
              <input type="hidden" name="back" value="/" />
              <button className="btn sm">Update now</button>
            </form>
          )}
        </div>
      </div>

      {setup && (
        <section className="card waiting" aria-label="Setup progress">
          <h2>Waiting for both players</h2>
          <p className="sub">The {settings.durationDays}-day challenge starts automatically the moment both of you finish setup.{win.demo ? " Until then, the numbers below are sample data." : ""}</p>
          {setup.map((s) => (
            <div key={s.participant.id} className="waiting-row">
              <Avatar name={s.profile ? s.participant.name : String(s.participant.slot)} color={s.participant.color} src={s.profile ? s.participant.avatar_url : null} size={40} />
              <div>
                <div style={{ fontWeight: 600 }}>{s.profile ? s.participant.name : `Player ${s.participant.slot}`}</div>
                <div className="mini-steps">
                  <span className={s.profile ? "on" : ""}>Profile</span>
                  <span className={s.accounts ? "on" : ""}>Accounts</span>
                  <span className={s.connected ? "on" : ""}>Connected {s.connectedCount}/3</span>
                  <span className={s.ready ? "on" : ""}>Ready</span>
                </div>
              </div>
              <span className="muted small tnum">{s.ready ? "Ready" : `${s.stepsDone}/4`}</span>
            </div>
          ))}
        </section>
      )}

      <section className="card" aria-label="Score">
        <div className="versus">
          <Side s={a} lead={leader === a} gap={gap} align="left" />
          <div className="mid">VS</div>
          <Side s={b} lead={leader === b} gap={gap} align="right" />
        </div>
        {total > 0 && (
          <div className="share" role="img" aria-label={`${a.participant.name} ${Math.round((a.totals.points / total) * 100)}% of all points, ${b.participant.name} ${Math.round((b.totals.points / total) * 100)}%`}>
            <div style={{ flex: Math.max(a.totals.points, 0), background: a.participant.color }} />
            <div style={{ flex: Math.max(b.totals.points, 0), background: b.participant.color }} />
          </div>
        )}
      </section>

      <div className="grid grid-2">
        <section className="card card-pad">
          <h2>Head to head</h2>
          <p className="sub">Only posts published during the challenge count.</p>
          <div className="table-wrap">
            <table className="table tnum">
              <thead>
                <tr>
                  <th></th>
                  <th><span className="cell-who"><i className="swatch" style={{ background: a.participant.color }} />{a.participant.name}</span></th>
                  <th><span className="cell-who"><i className="swatch" style={{ background: b.participant.color }} />{b.participant.name}</span></th>
                </tr>
              </thead>
              <tbody>
                <Row label="Points" a={a.totals.points} b={b.totals.points} />
                <Row label="Views" a={a.totals.views} b={b.totals.views} />
                <Row label="Likes" a={a.totals.likes} b={b.totals.likes} />
                <Row label="Comments" a={a.totals.comments} b={b.totals.comments} />
                <Row label="New followers" a={a.totals.followersGained} b={b.totals.followersGained} signedValue />
                <Row label="Posts" a={a.totals.posts} b={b.totals.posts} />
              </tbody>
            </table>
          </div>
        </section>

        <section className="card card-pad">
          <h2>Views by platform</h2>
          <p className="sub">Where each influencer is getting their views.</p>
          <div className="table-wrap">
            <table className="table tnum">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th><span className="cell-who"><i className="swatch" style={{ background: a.participant.color }} />{a.participant.name}</span></th>
                  <th><span className="cell-who"><i className="swatch" style={{ background: b.participant.color }} />{b.participant.name}</span></th>
                </tr>
              </thead>
              <tbody>
                {PLATFORMS.map((p) => {
                  const pa = a.platforms.find((x) => x.platform === p)!;
                  const pb = b.platforms.find((x) => x.platform === p)!;
                  return (
                    <tr key={p}>
                      <td>{PLATFORM_LABEL[p]}</td>
                      <td className={pa.views > pb.views ? "win" : undefined} title={`${full(pa.points)} points`}>{compact(pa.views)}</td>
                      <td className={pb.views > pa.views ? "win" : undefined} title={`${full(pb.points)} points`}>{compact(pb.views)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card card-pad">
        <h2>Points race</h2>
        <p className="sub">Running points total at the end of each day.</p>
        <LineChart
          days={days}
          unit="points"
          series={standings.map((s) => ({ name: s.participant.name, color: s.participant.color, values: s.daily.map((d) => d.points) }))}
        />
      </section>

      <p className="faint small">
        Scoring: 1 view = {w.view} pt · 1 like = {w.like} pts · 1 comment = {w.comment} pts · 1 new follower = {w.follower} pts. Change it on the <Link href="/admin">Admin</Link> page.
      </p>
    </div>
  );
}

function Side({ s, lead, gap, align }: { s: Standing; lead: boolean; gap: number; align: "left" | "right" }) {
  return (
    <Link href={`/p/${s.participant.id}`} className={`side ${align}`}>
      <div className="who">
        <Avatar name={s.participant.name} color={s.participant.color} src={s.participant.avatar_url} size={44} />
        <div>
          <div className="name">{s.participant.name}</div>
          <div className="muted small">{compact(s.totals.views)} views · {signed(s.totals.followersGained)} followers</div>
        </div>
      </div>
      <div>
        <div className="points tnum">{full(s.totals.points)}</div>
        <div className="points-label">points</div>
      </div>
      <div>{lead ? <span className="lead-pill">Leading by {compact(gap)}</span> : <span className="lead-pill" style={{ visibility: gap === 0 ? "visible" : "hidden" }}>Tied</span>}</div>
    </Link>
  );
}

function Row({ label, a, b, signedValue }: { label: string; a: number; b: number; signedValue?: boolean }) {
  const f = signedValue ? signed : full;
  return (
    <tr>
      <td>{label}</td>
      <td className={a > b ? "win" : undefined}>{f(a)}</td>
      <td className={b > a ? "win" : undefined}>{f(b)}</td>
    </tr>
  );
}
