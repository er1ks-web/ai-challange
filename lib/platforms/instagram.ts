import { createHmac } from "node:crypto";
import { fetchJson, type PostData, type Profile } from "./meta";

// Instagram API with Unified login (Facebook Login for Business + a configuration
// with Instagram assets). New Meta apps only get this setup. The login returns a
// business system-user token; with the configuration's expiry set to "Never" it
// doesn't need refreshing. No Facebook Page is needed.
const GRAPH = "https://graph.facebook.com";
const V = "v23.0";

const appId = () => process.env.INSTAGRAM_APP_ID!;
const appSecret = () => process.env.INSTAGRAM_APP_SECRET!;

export const igConfigured = () =>
  !!(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET && process.env.INSTAGRAM_CONFIG_ID);

/** Graph URL with access_token and appsecret_proof (needed if "Require app secret" is on). */
function g(path: string, token: string, params: Record<string, string> = {}): string {
  const u = new URL(path.startsWith("http") ? path : `${GRAPH}/${V}/${path}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", token);
  u.searchParams.set("appsecret_proof", createHmac("sha256", appSecret()).update(token).digest("hex"));
  return u.toString();
}

export function igAuthUrl(redirectUri: string, state: string): string {
  const u = new URL(`https://www.facebook.com/${V}/dialog/oauth`);
  u.searchParams.set("client_id", appId());
  u.searchParams.set("config_id", process.env.INSTAGRAM_CONFIG_ID!);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("override_default_response_type", "true");
  u.searchParams.set("state", state);
  // Shows "Log in with Instagram" next to Facebook, so players can pick an account
  // that isn't linked to a Facebook business portfolio yet.
  u.searchParams.set("prompt", "login");
  return u.toString();
}

export async function igExchangeCode(code: string, redirectUri: string) {
  const u = new URL(`${GRAPH}/${V}/oauth/access_token`);
  u.searchParams.set("client_id", appId());
  u.searchParams.set("client_secret", appSecret());
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("code", code);
  const r = await fetchJson<{ access_token: string; expires_in?: number }>(u.toString());
  return {
    accessToken: r.access_token,
    expiresAt: r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : null,
  };
}

async function igAccountId(token: string): Promise<string> {
  const r = await fetchJson<{ data?: { id: string; username?: string }[] }>(
    g("me/assigned_instagram_accounts", token, { fields: "id,username" }),
  );
  const id = r.data?.[0]?.id;
  if (!id) throw new Error("No Instagram account was shared during login. Reconnect and pick your Instagram account.");
  return id;
}

export async function igProfile(token: string): Promise<Profile> {
  const id = await igAccountId(token);
  const r = await fetchJson<{ id: string; username: string; profile_picture_url?: string; followers_count?: number }>(
    g(id, token, { fields: "id,username,profile_picture_url,followers_count" }),
  );
  return {
    externalId: String(r.id),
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
      g(`${mediaId}/insights`, token, { metric: "views" }),
    );
    const m = r.data?.[0];
    return Number(m?.values?.[0]?.value ?? m?.total_value?.value ?? 0);
  } catch {
    return 0;
  }
}

export async function igPosts(token: string, since: Date, until: Date, accountId?: string): Promise<PostData[]> {
  const id = accountId ?? (await igAccountId(token));
  const out: PostData[] = [];
  let url: string | null = g(`${id}/media`, token, {
    fields: "id,caption,media_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count",
    limit: "50",
  });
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
