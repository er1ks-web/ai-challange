import type { Db } from "./db";
import { PLATFORMS, type Platform } from "./platforms/meta";
import { addDays, dayKey, zonedMidnight } from "./time";

const DEMO_DAYS = 12;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CAPTIONS = [
  "POV: your AI bestie plans your whole week",
  "Trying the viral 5am routine for a week",
  "Rating your outfits, no mercy",
  "Things nobody tells you about moving abroad",
  "3 habits that changed my mornings",
  "Reacting to the weirdest trends this week",
  "A day in my life (as an AI)",
  "Answering your questions about me",
  "This city at night is unreal",
  "I tried the cheapest vs the most expensive",
  "Storytime: the day everything went wrong",
  "Quick tip that saves you an hour every day",
];

const BASE_VIEWS: Record<Platform, number> = { tiktok: 4200, instagram: 2400, youtube: 1600 };
const FOLLOW_RATE: Record<Platform, number> = { tiktok: 0.006, instagram: 0.009, youtube: 0.004 };

/** Replaces any sample data with a fresh 12-day sample challenge ending today. */
export async function writeDemo(db: Db, tz: string): Promise<void> {
  await clearDemoRows(db);
  const participants = await db.query<{ id: number; slot: number }>(
    "select id, slot from participants order by slot",
  );
  const today = dayKey(new Date(), tz);
  const start = addDays(today, -(DEMO_DAYS - 1));
  const now = Date.now();

  for (const p of participants) {
    const rand = rng(p.slot * 7919);
    const skill = p.slot === 1 ? 1 : 0.82;

    for (const platform of PLATFORMS) {
      type DemoPost = { day: number; finalViews: number; likeRate: number; commentRate: number; id: string; at: Date; caption: string };
      const posts: DemoPost[] = [];
      for (let d = 0; d < DEMO_DAYS; d++) {
        const count = platform === "youtube" ? (d % 2 === 0 ? 1 : 0) : rand() < 0.25 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const viral = rand() < 0.07 ? 8 + rand() * 10 : 1;
          const growth = 1 + d * 0.06;
          const finalViews = Math.round(BASE_VIEWS[platform] * skill * growth * (0.35 + rand() * 1.8) * viral);
          const at = new Date(zonedMidnight(addDays(start, d), tz).getTime() + (9 + rand() * 12) * 3600e3);
          if (at.getTime() > now) continue;
          posts.push({
            day: d,
            finalViews,
            likeRate: 0.04 + rand() * 0.05,
            commentRate: 0.002 + rand() * 0.004,
            id: `demo-${p.slot}-${platform}-${d}-${k}`,
            at,
            caption: CAPTIONS[Math.floor(rand() * CAPTIONS.length)],
          });
        }
      }

      const viewsAt = (post: DemoPost, t: number) =>
        t < post.day ? 0 : Math.round(post.finalViews * (1 - Math.exp(-(t - post.day + 1) / 1.6)));

      // Current numbers on each post
      for (const post of posts) {
        const v = viewsAt(post, DEMO_DAYS - 1);
        await db.query(
          `insert into posts (participant_id, platform, external_id, url, caption, thumbnail_url, published_at, views, likes, comments, is_demo)
           values ($1, $2, $3, null, $4, null, $5, $6, $7, $8, true)`,
          [p.id, platform, post.id, post.caption, post.at.toISOString(), v, Math.round(v * post.likeRate), Math.round(v * post.commentRate)],
        );
      }

      // Daily snapshots
      let followers = Math.round(80 + rand() * 120);
      let prevViews = 0;
      for (let t = 0; t < DEMO_DAYS; t++) {
        let views = 0, likes = 0, comments = 0;
        for (const post of posts) {
          const v = viewsAt(post, t);
          views += v;
          likes += Math.round(v * post.likeRate);
          comments += Math.round(v * post.commentRate);
        }
        if (t > 0) followers += Math.round((views - prevViews) * FOLLOW_RATE[platform] * (0.7 + rand() * 0.6));
        prevViews = views;
        await db.query(
          `insert into snapshots (participant_id, platform, day, followers, views, likes, comments, is_demo)
           values ($1, $2, $3, $4, $5, $6, $7, true)`,
          [p.id, platform, addDays(start, t), followers, views, likes, comments],
        );
      }
    }
  }

  await db.query(
    `insert into settings (key, value) values ('demoStart', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [JSON.stringify(start)],
  );
}

async function clearDemoRows(db: Db) {
  await db.query("delete from posts where is_demo = true");
  await db.query("delete from snapshots where is_demo = true");
}

export async function clearDemo(db: Db): Promise<void> {
  await clearDemoRows(db);
  await db.query(
    `insert into settings (key, value) values ('demoStart', 'null'::jsonb)
     on conflict (key) do update set value = excluded.value`,
  );
}
