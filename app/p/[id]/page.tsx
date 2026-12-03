/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/Avatar";
import { BarChart } from "@/components/charts";
import { getStandings, getTopPosts } from "@/lib/challenge";
import { q } from "@/lib/db";
import { compact, full, signed, timeAgo } from "@/lib/format";
import { PLATFORM_LABEL, type Platform } from "@/lib/platforms/meta";

import { requireMe } from "@/lib/me";
export const dynamic = "force-dynamic";

export default async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireMe();
  const { standings, window: win, days } = await getStandings();
  const me = standings.find((s) => s.participant.id === Number(id));
  if (!me) notFound();
  const rival = standings.find((s) => s !== me)!;
  const top = await getTopPosts(me.participant.id, 9);
  const conns = await q("select platform, handle, status, last_synced_at from connections where participant_id=$1", [me.participant.id]);
  const p = me.participant;
  const t = me.totals;

  const dailyViews = me.daily.map((d, i) => d.views - (i ? me.daily[i - 1].views : 0));
  const diff = t.points - rival.totals.points;

  return (
    <div className="stack">
      <div className="page-head">
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <Avatar name={p.name} color={p.color} src={p.avatar_url} size={56} />
          <div>
            <h1>{p.name}</h1>
            <p>
              {diff === 0 ? "Tied with " : diff > 0 ? `${compact(diff)} points ahead of ` : `${compact(-diff)} points behind `}
              <Link href={`/p/${rival.participant.id}`}>{rival.participant.name}</Link>
              {win.started && !win.finished && ` · day ${win.dayIndex} of ${win.durationDays}`}
            </p>
          </div>
        </div>
        <div className="btn-row">
          {(["tiktok", "instagram", "youtube"] as Platform[]).map((pl) => {
            const c = conns.find((x) => x.platform === pl);
            return (
              <span key={pl} className="chip" title={c ? `Updated ${timeAgo(c.last_synced_at)}` : "Not connected"}>
                <span className={`status ${c ? (c.status === "error" ? "err" : "ok") : "off"}`}><span className="dot" /></span>
                {PLATFORM_LABEL[pl]}{c?.handle ? ` · ${c.handle}` : ""}
              </span>
            );
          })}
        </div>
      </div>

      <div className="kpis">
        <Kpi label="Points" value={full(t.points)} note={`${compact(rival.totals.points)} for ${rival.participant.name}`} />
        <Kpi label="Views" value={compact(t.views)} note={`${t.posts} posts`} />
        <Kpi label="New followers" value={signed(t.followersGained)} note={t.followers !== null ? `${compact(t.followers)} total` : "—"} />
        <Kpi label="Likes" value={compact(t.likes)} note={t.views ? `${((t.likes / t.views) * 100).toFixed(1)}% of views` : "—"} />
        <Kpi label="Comments" value={compact(t.comments)} note={t.views ? `${((t.comments / t.views) * 1000).toFixed(1)} per 1K views` : "—"} />
      </div>

      <section className="card card-pad">
        <h2>Views per day</h2>
        <p className="sub">New views gained each day on challenge posts.</p>
        <BarChart days={days} values={dailyViews} color={p.color} unit="Views" />
      </section>

      <section className="card card-pad">
        <h2>By platform</h2>
        <p className="sub">Points are worked out the same way on every platform.</p>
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
              {me.platforms.map((x) => (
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
