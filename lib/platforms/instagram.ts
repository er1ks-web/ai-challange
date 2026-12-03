import { fetchJson, type PostData, type Profile } from "./meta";

// Instagram API with Instagram Login (Creator / Business accounts).
const GRAPH = "https://graph.instagram.com";
const V = "v23.0";
const SCOPES = "instagram_business_basic,instagram_business_manage_insights";

export const igConfigured = () => !!(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET);

export function igAuthUrl(redirectUri: string, state: string): string {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", process.env.INSTAGRAM_APP_ID!);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES);
  u.searchParams.set("state", state);
  return u.toString();
}

export async function igExchangeCode(code: string, redirectUri: string) {
  const body = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID!,
    client_secret: process.env.INSTAGRAM_APP_SECRET!,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code,
  });
  const short = await fetchJson<{ access_token: string; user_id: number | string }>(
    "https://api.instagram.com/oauth/access_token",
    { method: "POST", body },
  );
  const long = await fetchJson<{ access_token: string; expires_in: number }>(
    `${GRAPH}/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(
      process.env.INSTAGRAM_APP_SECRET!,
    )}&access_token=${encodeURIComponent(short.access_token)}`,
  );
  return {
    accessToken: long.access_token,
    expiresAt: new Date(Date.now() + long.expires_in * 1000),
  };
}

/** Long-lived tokens last 60 days and can be refreshed once they are a day old. */
export async function igRefresh(token: string) {
  const r = await fetchJson<{ access_token: string; expires_in: number }>(
    `${GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`,
  );
  return { accessToken: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

export async function igProfile(token: string): Promise<Profile> {
  const r = await fetchJson<{
    user_id?: string;
    id: string;
    username: string;
    profile_picture_url?: string;
    followers_count?: number;
  }>(`${GRAPH}/${V}/me?fields=user_id,username,profile_picture_url,followers_count&access_token=${encodeURIComponent(token)}`);
  return {
    externalId: String(r.user_id ?? r.id),
    handle: `@${r.username}`,
    avatarUrl: r.profile_picture_url ?? null,
    followers: typeof r.followers_count === "number" ? r.followers_count : null,
  };
}

type IgMedia = {
  id: string;
  caption?: string;
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
};

async function igViews(mediaId: string, token: string): Promise<number> {
  try {
    const r = await fetchJson<{ data?: { values?: { value: number }[]; total_value?: { value: number } }[] }>(
      `${GRAPH}/${V}/${mediaId}/insights?metric=views&access_token=${encodeURIComponent(token)}`,
    );
    const m = r.data?.[0];
    return Number(m?.values?.[0]?.value ?? m?.total_value?.value ?? 0);
  } catch {
    return 0;
  }
}

export async function igPosts(token: string, since: Date, until: Date): Promise<PostData[]> {
  const out: PostData[] = [];
  let url: string | null =
    `${GRAPH}/${V}/me/media?fields=id,caption,media_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count&limit=50&access_token=${encodeURIComponent(token)}`;
  for (let page = 0; url && page < 6; page++) {
    const r: { data: IgMedia[]; paging?: { next?: string } } = await fetchJson(url);
    let reachedOld = false;
    for (const m of r.data) {
      const at = new Date(m.timestamp);
      if (at < since) {
        reachedOld = true;
        continue;
      }
      if (at >= until) continue;
      out.push({
        externalId: m.id,
        url: m.permalink ?? null,
        caption: m.caption ?? null,
        thumbnailUrl: m.thumbnail_url ?? (m.media_type !== "VIDEO" ? m.media_url ?? null : null),
        publishedAt: at,
        views: await igViews(m.id, token),
        likes: m.like_count ?? 0,
        comments: m.comments_count ?? 0,
      });
    }
    url = reachedOld ? null : r.paging?.next ?? null;
  }
  return out;
}
