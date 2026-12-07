import { num, numOrNull, q } from "./db";
import { PLATFORMS, type Platform } from "./platforms/meta";
import { getSettings, type Settings, type Weights } from "./settings";
import { addDays, dayKey, zonedMidnight } from "./time";

export type ChallengeWindow = {
  demo: boolean;
  started: boolean;
  finished: boolean;
  startDay: string | null;
  endDay: string | null; // exclusive
  start: Date | null;
  end: Date | null;
  dayIndex: number; // 1-based, clamped to the duration
  durationDays: number;
  tz: string;
  today: string;
};

/**
 * The challenge runs for exactly `durationDays` x 24 h from the moment both players were ready.
 * Sample data uses a window starting at midnight 11 days ago.
 */
export function getWindow(s: Settings): ChallengeWindow {
  const tz = s.timezone;
  const today = dayKey(new Date(), tz);
  const demo = !!s.demoStart;
  const durationDays = s.durationDays;
  const start = demo ? zonedMidnight(s.demoStart!, tz) : s.startAt ? new Date(s.startAt) : null;
  if (!start) {
    return { demo, started: false, finished: false, startDay: null, endDay: null, start: null, end: null, dayIndex: 0, durationDays, tz, today };
  }
  const end = new Date(start.getTime() + durationDays * 864e5);
  const startDay = dayKey(start, tz);
  const endDay = addDays(dayKey(new Date(end.getTime() - 1), tz), 1);
  const now = Date.now();
  const started = now >= start.getTime();
  const finished = now >= end.getTime();
  const dayIndex = started
    ? Math.min(durationDays, Math.floor((Math.min(now, end.getTime() - 1) - start.getTime()) / 864e5) + 1)
    : 0;
  return { demo, started, finished, startDay, endDay, start, end, dayIndex, durationDays, tz, today };
}

export type Participant = {
  id: number;
  slot: number;
  name: string;
  color: string;
  avatar_url: string | null;
  claimed_at: Date | null;
  profile_done: boolean;
  accounts_done: boolean;
  ready_at: Date | null;
};

export type Totals = {
  posts: number;
  views: number;
  likes: number;
  comments: number;
  followers: number | null;
  followersGained: number;
  points: number;
};

export type PlatformStats = Totals & { platform: Platform };

export type DayPoint = {
  day: string;
  views: number;
  likes: number;
  comments: number;
  followersGained: number;
  points: number;
};

export type Standing = {
  participant: Participant;
  totals: Totals;
  platforms: PlatformStats[];
  daily: DayPoint[];
};

export function scorePoints(w: Weights, t: { views: number; likes: number; comments: number; followersGained: number }) {
  return t.views * w.view + t.likes * w.like + t.comments * w.comment + t.followersGained * w.follower;
}

export async function getParticipants(): Promise<Participant[]> {
  return q<Participant>(
    "select id, slot, name, color, avatar_url, claimed_at, profile_done, accounts_done, ready_at from participants order by slot",
  );
}

export async function getStandings() {
  const settings = await getSettings();
  const win = getWindow(settings);
  const w = settings.weights;
  const participants = await getParticipants();

  const days: string[] = [];
  if (win.startDay && win.started) {
    const lastDay = dayKey(new Date(Math.min(Date.now(), win.end!.getTime() - 1)), win.tz);
    for (let d = win.startDay; d <= lastDay; d = addDays(d, 1)) days.push(d);
  }

  const postAgg = win.started
    ? await q(
        `select participant_id, platform, count(*) as posts, coalesce(sum(views),0) as views,
                coalesce(sum(likes),0) as likes, coalesce(sum(comments),0) as comments
           from posts
          where is_demo = $1 and published_at >= $2 and published_at < $3
          group by participant_id, platform`,
        [win.demo, win.start!.toISOString(), win.end!.toISOString()],
      )
    : [];

  const snaps = win.started
    ? await q(
        `select participant_id, platform, day, followers, views, likes, comments
           from snapshots
          where is_demo = $1 and day >= $2 and day < $3
          order by day`,
        [win.demo, win.startDay, win.endDay],
      )
    : [];

  const conns = await q("select participant_id, platform, followers from connections");

  // Per-post rows, used to estimate the days before tracking began (a start date in the past).
  const postRows = win.started
    ? await q(
        `select participant_id, platform, published_at, views, likes, comments
           from posts
          where is_demo = $1 and published_at >= $2 and published_at < $3`,
        [win.demo, win.start!.toISOString(), win.end!.toISOString()],
      )
    : [];
  const manualBase: Partial<Record<string, number>> = win.demo ? {} : settings.startFollowers;

  const standings: Standing[] = participants.map((p) => {
    const platforms: PlatformStats[] = PLATFORMS.map((platform) => {
      const a = postAgg.find((r) => r.participant_id === p.id && r.platform === platform);
      const ps = snaps.filter((r) => r.participant_id === p.id && r.platform === platform);
      const withF = ps.filter((r) => r.followers !== null);
      const baseline = manualBase[platform] ?? (withF.length ? num(withF[0].followers) : null);
      const conn = conns.find((c) => c.participant_id === p.id && c.platform === platform);
      const current = win.demo
        ? withF.length ? num(withF[withF.length - 1].followers) : null
        : numOrNull(conn?.followers) ?? (withF.length ? num(withF[withF.length - 1].followers) : null);
      const followersGained = baseline !== null && current !== null ? current - baseline : 0;
      const t = {
        posts: num(a?.posts),
        views: num(a?.views),
        likes: num(a?.likes),
        comments: num(a?.comments),
        followers: current,
        followersGained,
      };
      return { platform, ...t, points: scorePoints(w, t) };
    });

    const totals: Totals = {
      posts: sum(platforms, "posts"),
      views: sum(platforms, "views"),
      likes: sum(platforms, "likes"),
      comments: sum(platforms, "comments"),
      followers: platforms.some((x) => x.followers !== null)
        ? platforms.reduce((s, x) => s + (x.followers ?? 0), 0)
        : null,
      followersGained: sum(platforms, "followersGained"),
      points: sum(platforms, "points"),
    };

    // Daily cumulative series, carrying each platform's last snapshot forward.
    const daily: DayPoint[] = [];
    const last: Record<string, { views: number; likes: number; comments: number; followers: number | null }> = {};
    const baselines: Record<string, number | null> = {};
    for (const platform of PLATFORMS) {
      const first = snaps.find((r) => r.participant_id === p.id && r.platform === platform && r.followers !== null);
      baselines[platform] = manualBase[platform] ?? (first ? num(first.followers) : null);
    }
    // Before a platform's first snapshot, estimate each day from the posts published up to
    // that day (with their current numbers). Followers gained are unknown for those days.
    const firstSnapDay: Record<string, string | null> = {};
    for (const platform of PLATFORMS) {
      const fsn = snaps.find((r) => r.participant_id === p.id && r.platform === platform);
      firstSnapDay[platform] = fsn ? String(fsn.day) : null;
    }
    const myPosts = postRows
      .filter((r) => r.participant_id === p.id)
      .map((r) => ({
        platform: r.platform as string,
        day: dayKey(new Date(r.published_at), win.tz),
        views: num(r.views),
        likes: num(r.likes),
        comments: num(r.comments),
      }));
    const estimate = (platform: string, day: string) => {
      let views = 0, likes = 0, comments = 0;
      for (const x of myPosts) {
        if (x.platform === platform && x.day <= day) {
          views += x.views;
          likes += x.likes;
          comments += x.comments;
        }
      }
      return { views, likes, comments, followers: null as number | null };
    };
    for (const day of days) {
      let views = 0, likes = 0, comments = 0, followersGained = 0;
      for (const platform of PLATFORMS) {
        const s = snaps.find((r) => r.participant_id === p.id && r.platform === platform && r.day === day);
        if (s) last[platform] = { views: num(s.views), likes: num(s.likes), comments: num(s.comments), followers: numOrNull(s.followers) };
        const fsd = firstSnapDay[platform];
        const l = !win.demo && (fsd === null || day < fsd) ? estimate(platform, day) : last[platform];
        if (!l) continue;
        views += l.views;
        likes += l.likes;
        comments += l.comments;
        const b = baselines[platform];
        if (b !== null && l.followers !== null) followersGained += l.followers - b;
      }
      const t = { views, likes, comments, followersGained };
      daily.push({ day, ...t, points: scorePoints(w, t) });
    }
    // Make the last point match the live totals (posts may have synced after the snapshot).
    if (daily.length && !win.finished) {
      const d = daily[daily.length - 1];
      Object.assign(d, {
        views: totals.views,
        likes: totals.likes,
        comments: totals.comments,
        followersGained: totals.followersGained,
        points: totals.points,
      });
    }

    return { participant: p, totals, platforms, daily };
  });

  return { settings, window: win, standings, days };
}

function sum<T>(arr: T[], key: keyof T): number {
  return arr.reduce((s, x) => s + Number(x[key] ?? 0), 0);
}

export type TopPost = {
  id: number;
  platform: Platform;
  url: string | null;
  caption: string | null;
  thumbnail_url: string | null;
  published_at: Date;
  views: number;
  likes: number;
  comments: number;
  points: number;
};

export async function getTopPosts(participantId: number, limit = 9): Promise<TopPost[]> {
  const settings = await getSettings();
  const win = getWindow(settings);
  if (!win.started) return [];
  const w = settings.weights;
  const rows = await q(
    `select id, platform, url, caption, thumbnail_url, published_at, views, likes, comments,
            (views * $5::float8 + likes * $6::float8 + comments * $7::float8) as points
       from posts
      where participant_id = $1 and is_demo = $2 and published_at >= $3 and published_at < $4
      order by points desc
      limit ${Math.max(1, Math.min(50, limit))}`,
    [participantId, win.demo, win.start!.toISOString(), win.end!.toISOString(), w.view, w.like, w.comment],
  );
  return rows.map((r) => ({
    id: r.id,
    platform: r.platform,
    url: r.url,
    caption: r.caption,
    thumbnail_url: r.thumbnail_url,
    published_at: new Date(r.published_at),
    views: num(r.views),
    likes: num(r.likes),
    comments: num(r.comments),
    points: num(r.points),
  }));
}
