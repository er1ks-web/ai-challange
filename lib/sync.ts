import { num, q, type Row } from "./db";
import { decrypt, encrypt } from "./crypto";
import { getWindow, type ChallengeWindow } from "./challenge";
import type { Platform, PostData, Profile } from "./platforms/meta";
import { igPosts, igProfile, igRefresh } from "./platforms/instagram";
import { ttPosts, ttProfile, ttRefresh } from "./platforms/tiktok";
import { ytFindChannel, ytPosts } from "./platforms/youtube";
import { getSettings, setSettings } from "./settings";
import { dayKey } from "./time";

export type SavedTokens = {
  accessToken?: string | null;
  refreshToken?: string | null;
  expiresAt?: Date | null;
  refreshExpiresAt?: Date | null;
};

/** Stores (or replaces) a participant's connection to a platform. */
export async function saveConnection(
  participantId: number,
  platform: Platform,
  profile: Profile,
  tokens: SavedTokens,
  meta: Record<string, unknown> = {},
): Promise<number> {
  const rows = await q<{ id: number }>(
    `insert into connections (participant_id, platform, external_id, handle, avatar_url, followers,
                              access_token, refresh_token, token_expires_at, refresh_expires_at, meta,
                              status, last_error, connected_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,'connected',null,now())
     on conflict (participant_id, platform) do update set
       external_id = excluded.external_id, handle = excluded.handle, avatar_url = excluded.avatar_url,
       followers = excluded.followers, access_token = excluded.access_token,
       refresh_token = excluded.refresh_token, token_expires_at = excluded.token_expires_at,
       refresh_expires_at = excluded.refresh_expires_at, meta = excluded.meta,
       status = 'connected', last_error = null, connected_at = now()
     returning id`,
    [
      participantId,
      platform,
      profile.externalId,
      profile.handle,
      profile.avatarUrl,
      profile.followers,
      encrypt(tokens.accessToken),
      encrypt(tokens.refreshToken),
      tokens.expiresAt?.toISOString() ?? null,
      tokens.refreshExpiresAt?.toISOString() ?? null,
      JSON.stringify(meta),
    ],
  );

  return rows[0].id;
}

async function refreshIfNeeded(c: Row): Promise<string | null> {
  const token = decrypt(c.access_token);
  const exp = c.token_expires_at ? new Date(c.token_expires_at).getTime() : null;
  const now = Date.now();

  if (c.platform === "instagram" && token && exp && exp - now < 10 * 864e5) {
    const r = await igRefresh(token);
    await q("update connections set access_token=$2, token_expires_at=$3 where id=$1", [
      c.id,
      encrypt(r.accessToken),
      r.expiresAt.toISOString(),
    ]);
    return r.accessToken;
  }

  if (c.platform === "tiktok" && (!token || !exp || exp - now < 60 * 60e3)) {
    const refresh = decrypt(c.refresh_token);
    if (!refresh) throw new Error("TikTok login expired, reconnect the account");
    const r = await ttRefresh(refresh);
    await q(
      "update connections set access_token=$2, refresh_token=$3, token_expires_at=$4, refresh_expires_at=$5 where id=$1",
      [c.id, encrypt(r.accessToken), encrypt(r.refreshToken ?? refresh), r.expiresAt.toISOString(), r.refreshExpiresAt?.toISOString() ?? null],
    );
    return r.accessToken;
  }

  return token;
}

async function fetchPlatform(c: Row, win: ChallengeWindow, withPosts: boolean) {
  const since = win.start!;
  const until = win.end!;
  if (c.platform === "youtube") {
    const ch = await ytFindChannel(c.external_id);
    const posts = withPosts ? await ytPosts(ch.uploads, since, until) : [];
    return { profile: ch as Profile, posts };
  }
  const token = await refreshIfNeeded(c);
  if (!token) throw new Error("Missing login, reconnect the account");
  if (c.platform === "instagram") {
    const profile = await igProfile(token);
    const posts = withPosts ? await igPosts(token, since, until) : [];
    return { profile, posts };
  }
  if (c.platform === "tiktok") {
    const profile = await ttProfile(token);
    const posts = withPosts ? await ttPosts(token, since, until) : [];
    return { profile, posts };
  }
  throw new Error(`Unknown platform ${c.platform}`);
}

async function upsertPosts(participantId: number, platform: string, posts: PostData[]) {
  for (const p of posts) {
    await q(
      `insert into posts (participant_id, platform, external_id, url, caption, thumbnail_url, published_at, views, likes, comments, is_demo, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,now())
       on conflict (platform, external_id) do update set
         url = excluded.url, caption = excluded.caption, thumbnail_url = excluded.thumbnail_url,
         views = excluded.views, likes = excluded.likes, comments = excluded.comments, updated_at = now()`,
      [participantId, platform, p.externalId, p.url, p.caption?.slice(0, 500) ?? null, p.thumbnailUrl, p.publishedAt.toISOString(), p.views, p.likes, p.comments],
    );
  }
}

async function writeSnapshot(participantId: number, platform: string, followers: number | null, win: ChallengeWindow) {
  const agg = await q(
    `select coalesce(sum(views),0) as views, coalesce(sum(likes),0) as likes, coalesce(sum(comments),0) as comments
       from posts where participant_id=$1 and platform=$2 and is_demo=false and published_at >= $3 and published_at < $4`,
    [participantId, platform, win.start!.toISOString(), win.end!.toISOString()],
  );
  const a = agg[0] ?? {};
  await q(
    `insert into snapshots (participant_id, platform, day, followers, views, likes, comments, is_demo)
     values ($1,$2,$3,$4,$5,$6,$7,false)
     on conflict (participant_id, platform, day, is_demo) do update set
       followers = excluded.followers, views = excluded.views, likes = excluded.likes, comments = excluded.comments`,
    [participantId, platform, dayKey(new Date(), win.tz), followers, num(a.views), num(a.likes), num(a.comments)],
  );
}

export async function syncConnection(connectionId: number): Promise<{ ok: boolean; error?: string }> {
  const settings = await getSettings();
  // Real accounts are always measured against the real challenge window, never the sample one.
  const win = getWindow({ ...settings, demoStart: null });
  const [c] = await q("select * from connections where id=$1", [connectionId]);
  if (!c) return { ok: false, error: "Connection not found" };

  // Once the challenge is over, the numbers are frozen.
  if (win.finished) return { ok: true };

  const active = win.started && !win.finished;
  try {
    const { profile, posts } = await fetchPlatform(c, win, active);
    await q(
      `update connections set handle=$2, avatar_url=$3, followers=$4, status='connected', last_error=null, last_synced_at=now() where id=$1`,
      [c.id, profile.handle, profile.avatarUrl, profile.followers],
    );
    if (active) {
      await upsertPosts(c.participant_id, c.platform, posts);
      await writeSnapshot(c.participant_id, c.platform, profile.followers, win);
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await q("update connections set status='error', last_error=$2, last_synced_at=now() where id=$1", [c.id, msg.slice(0, 500)]);
    return { ok: false, error: msg };
  }
}

const g = globalThis as unknown as { __aicSyncing?: Promise<string> };

export function syncAll(): Promise<string> {
  if (g.__aicSyncing) return g.__aicSyncing;
  g.__aicSyncing = (async () => {
    try {
      const conns = await q<{ id: number }>("select id from connections order by id");
      let ok = 0;
      let failed = 0;
      for (const c of conns) {
        const r = await syncConnection(c.id);
        if (r.ok) ok++;
        else failed++;
      }
      const summary = conns.length
        ? `${ok} of ${conns.length} accounts updated${failed ? `, ${failed} failed` : ""}`
        : "No accounts connected yet";
      await setSettings({ lastSyncAt: new Date().toISOString(), lastSyncSummary: summary });
      return summary;
    } finally {
      g.__aicSyncing = undefined;
    }
  })();
  return g.__aicSyncing;
}
