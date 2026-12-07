/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import Avatar from "@/components/Avatar";
import Countdown from "@/components/Countdown";
import { BarChart, LineChart } from "@/components/charts";
import { getStandings, getTopPosts } from "@/lib/challenge";
import { q } from "@/lib/db";
import { compact, full, signed, timeAgo } from "@/lib/format";
import { requireMe } from "@/lib/me";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/platforms/meta";
import { shortDay } from "@/lib/time";
import { syncNow } from "./actions";

export const dynamic = "force-dynamic";

// Single-player dashboard. The two-player leaderboard is kept on the "two-player" git branch.
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const me = await requireMe();
  const { standings, window: win, days, settings } = await getStandings();
  const s = standings.find((x) => x.participant.id === me.id)!;
  const p = s.participant;
  const t = s.totals;
  const w = settings.weights;
  const top = win.started ? await getTopPosts(p.id, 9) : [];
  const conns = await q("select platform, handle, status, last_synced_at from connections where participant_id=$1", [p.id]);
  const [first] = win.demo ? [] : await q("select min(day) as day from snapshots where is_demo = false and participant_id = $1", [p.id]);
  const trackedFrom: string | null = first?.day ?? null;
  const estimated = !win.demo && !!win.startDay && days.length > 0 && (!trackedFrom || trackedFrom > win.startDay);

  const dailyViews = s.daily.map((d, i) => d.views - (i ? s.daily[i - 1].views : 0));
  const name = p.profile_done ? p.name : "Your influencer";

  return (
    <div className="stack">
      {msg && <div className="flash">{msg}</div>}
      <div className="page-head">
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <Avatar name={name} color={p.color} src={p.avatar_url} size={56} />
          <div>
            <h1>{name}</h1>
            <p>
              {!win.start && "Challenge not started yet."}
              {win.start && !win.started && "Challenge starts soon."}
              {win.started && !win.finished && `Day ${win.dayIndex} of ${win.durationDays}`}
              {win.finished && `Finished: final ${win.durationDays}-day results`}
            </p>
          </div>
        </div>
        <div className="btn-row">
          {win.started && !win.finished && win.end && (
            <span className="chip live"><Countdown to={win.end.toISOString()} /></span>
          )}
          {!win.start && <Link className="btn primary" href="/setup">Start the challenge</Link>}
          <span className="chip">Updated {timeAgo(settings.lastSyncAt)}</span>
          {!win.demo && (
            <form action={syncNow} className="inline">
              <input type="hidden" name="back" value="/" />
              <button className="btn sm">Update now</button>
            </form>
          )}
        </div>
      </div>

      <div className="btn-row">
        {PLATFORMS.map((pl) => {
          const c = conns.find((x) => x.platform === pl);
          return (
            <span key={pl} className="chip" title={c ? `Updated ${timeAgo(c.last_synced_at)}` : "Not connected"}>
              <span className={`status ${c ? (c.status === "error" ? "err" : "ok") : "off"}`}><span className="dot" /></span>
              {PLATFORM_LABEL[pl]}{c?.handle ? ` · ${c.handle}` : " · not connected"}
            </span>
          );
        })}
      </div>

      <div className="kpis">
        <Kpi label="Points" value={full(t.points)} note={`${t.posts} posts`} />
        <Kpi label="Views" value={compact(t.views)} note={t.posts ? `${compact(Math.round(t.views / t.posts))} per post` : "—"} />
        <Kpi label="New followers" value={signed(t.followersGained)} note={t.followers !== null ? `${compact(t.followers)} total` : "—"} />
        <Kpi label="Likes" value={compact(t.likes)} note={t.views ? `${((t.likes / t.views) * 100).toFixed(1)}% of views` : "—"} />
        <Kpi label="Comments" value={compact(t.comments)} note={t.views ? `${((t.comments / t.views) * 1000).toFixed(1)} per 1K views` : "—"} />
      </div>

      {days.length > 0 && (
        <div className="grid grid-2">
          <section className="card card-pad">
            <h2>Total views</h2>
            <p className="sub">Running total at the end of each day, all platforms.</p>
            <LineChart days={days} unit="views" series={[{ name, color: p.color, values: s.daily.map((d) => d.views) }]} />
          </section>
          <section className="card card-pad">
            <h2>Views per day</h2>
            <p className="sub">New views gained each day on challenge posts.</p>
            <BarChart days={days} values={dailyViews} color={p.color} unit="Views" />
          </section>
        </div>
      )}
      {estimated && (
        <p className="faint small">
          Tracking began {trackedFrom ? shortDay(trackedFrom) : "with the next update"}. Earlier days are estimated from when each post was published, and new followers are counted from the starting numbers on the Admin page.
        </p>
      )}

      <section className="card card-pad">
        <h2>By platform</h2>
        <p className="sub">Only posts published during the challenge count.</p>
        <div className="table-wrap">
          <table className="table tnum">
            <thead>
              <tr>
                <th>Platform</th>
                <th>Followers</th>
                <th>New followers</th>
                <th>Posts</th>
                <th>Views</th>
                <th>Likes</th>
                <th>Comments</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {s.platforms.map((x) => (
                <tr key={x.platform}>
                  <td>{PLATFORM_LABEL[x.platform]}</td>
                  <td>{x.followers === null ? "—" : full(x.followers)}</td>
                  <td>{signed(x.followersGained)}</td>
                  <td>{x.posts}</td>
                  <td>{full(x.views)}</td>
                  <td>{full(x.likes)}</td>
                  <td>{full(x.comments)}</td>
                  <td className="win">{full(x.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="page-head" style={{ marginBottom: 12 }}>
          <div>
            <h1 style={{ fontSize: 18 }}>Top posts</h1>
            <p>Ranked by points.</p>
          </div>
        </div>
        {top.length === 0 ? (
          <div className="card empty">No posts in the challenge yet.</div>
        ) : (
          <div className="posts">
            {top.map((post, i) => {
              const Tag = post.url ? "a" : "div";
              return (
                <Tag key={post.id} className="card post" {...(post.url ? { href: post.url, target: "_blank", rel: "noreferrer" } : {})}>
                  <div className="thumb">
                    {post.thumbnail_url ? <img src={post.thumbnail_url} alt="" loading="lazy" /> : <span>No preview</span>}
                    <span className="rank">#{i + 1}</span>
                    <span className="plat">{PLATFORM_LABEL[post.platform]}</span>
                  </div>
                  <div className="body">
                    <div className="cap">{post.caption || "Untitled post"}</div>
                    <div className="stats tnum">
                      <span className="pts">{compact(post.points)} pts</span>
                      <span>{compact(post.views)} views</span>
                      <span>{compact(post.likes)} likes</span>
                      <span>{compact(post.comments)} comments</span>
                    </div>
                    <div className="faint small">{post.published_at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</div>
                  </div>
                </Tag>
              );
            })}
          </div>
        )}
      </section>

      <p className="faint small">
        Scoring: 1 view = {w.view} pt · 1 like = {w.like} pts · 1 comment = {w.comment} pts · 1 new follower = {w.follower} pts. Change it on the <Link href="/admin">Admin</Link> page.
      </p>
    </div>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card kpi">
      <div className="label">{label}</div>
      <div className="value tnum">{value}</div>
      <div className="note">{note}</div>
    </div>
  );
}
