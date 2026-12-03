import { fetchJson, type PostData, type Profile } from "./meta";

// TikTok Login Kit + Display API.
const API = "https://open.tiktokapis.com/v2";
const SCOPES = "user.info.basic,user.info.stats,video.list";

export const ttConfigured = () => !!(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);

export function ttAuthUrl(redirectUri: string, state: string): string {
  const u = new URL("https://www.tiktok.com/v2/auth/authorize/");
  u.searchParams.set("client_key", process.env.TIKTOK_CLIENT_KEY!);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  return u.toString();
}

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  open_id?: string;
  refresh_token?: string;
  refresh_expires_in?: number;
  error?: string;
  error_description?: string;
};

function toTokens(r: TokenResponse) {
  if (!r.access_token) throw new Error(r.error_description || r.error || "TikTok did not return a token");
  return {
    accessToken: r.access_token,
    refreshToken: r.refresh_token ?? null,
    expiresAt: new Date(Date.now() + (r.expires_in ?? 86400) * 1000),
    refreshExpiresAt: r.refresh_expires_in ? new Date(Date.now() + r.refresh_expires_in * 1000) : null,
    openId: r.open_id ?? null,
  };
}

async function tokenRequest(params: Record<string, string>) {
  const body = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY!,
    client_secret: process.env.TIKTOK_CLIENT_SECRET!,
    ...params,
  });
  return toTokens(
    await fetchJson<TokenResponse>(`${API}/oauth/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }),
  );
}

export const ttExchangeCode = (code: string, redirectUri: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });

export const ttRefresh = (refreshToken: string) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

type TtEnvelope<T> = { data: T; error?: { code: string; message: string } };

function check<T>(r: TtEnvelope<T>): T {
  if (r.error && r.error.code !== "ok") throw new Error(r.error.message || r.error.code);
  return r.data;
}

export async function ttProfile(token: string): Promise<Profile> {
  const r = await fetchJson<TtEnvelope<{ user: { open_id: string; display_name?: string; avatar_url?: string; follower_count?: number } }>>(
    `${API}/user/info/?fields=open_id,display_name,avatar_url,follower_count`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const u = check(r).user;
  return {
    externalId: u.open_id,
    handle: u.display_name ?? "TikTok account",
    avatarUrl: u.avatar_url ?? null,
    followers: typeof u.follower_count === "number" ? u.follower_count : null,
  };
}

type TtVideo = {
  id: string;
  title?: string;
  video_description?: string;
  create_time: number;
  cover_image_url?: string;
  share_url?: string;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
};

export async function ttPosts(token: string, since: Date, until: Date): Promise<PostData[]> {
  const out: PostData[] = [];
  let cursor: number | undefined;
  for (let page = 0; page < 10; page++) {
    const r = await fetchJson<TtEnvelope<{ videos: TtVideo[]; cursor: number; has_more: boolean }>>(
      `${API}/video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(cursor ? { max_count: 20, cursor } : { max_count: 20 }),
      },
    );
    const data = check(r);
    let reachedOld = false;
    for (const v of data.videos ?? []) {
      const at = new Date(v.create_time * 1000);
      if (at < since) {
        reachedOld = true;
        continue;
      }
      if (at >= until) continue;
      out.push({
        externalId: v.id,
        url: v.share_url ?? null,
        caption: v.title || v.video_description || null,
        thumbnailUrl: v.cover_image_url ?? null,
        publishedAt: at,
        views: v.view_count ?? 0,
        likes: v.like_count ?? 0,
        comments: v.comment_count ?? 0,
      });
    }
    if (reachedOld || !data.has_more) break;
    cursor = data.cursor;
  }
  return out;
}
