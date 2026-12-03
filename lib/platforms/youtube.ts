import { fetchJson, type PostData, type Profile } from "./meta";

// YouTube Data API v3. Public data, so only an API key is needed (no login).
const API = "https://www.googleapis.com/youtube/v3";

export const ytConfigured = () => !!process.env.YOUTUBE_API_KEY;
const key = () => encodeURIComponent(process.env.YOUTUBE_API_KEY!);

type Channel = {
  id: string;
  snippet: { title: string; customUrl?: string; thumbnails?: { default?: { url: string } } };
  statistics: { subscriberCount?: string; hiddenSubscriberCount?: boolean };
  contentDetails: { relatedPlaylists: { uploads: string } };
};

/** Accepts a channel URL, @handle or channel ID (UC...). */
export async function ytFindChannel(input: string): Promise<Profile & { uploads: string }> {
  const raw = input.trim();
  const idMatch = raw.match(/(UC[\w-]{22})/);
  const handleMatch = raw.match(/@([\w.\-·]+)/) ?? (!raw.includes("/") ? [raw, raw.replace(/^@/, "")] : null);
  let query: string;
  if (idMatch) query = `id=${idMatch[1]}`;
  else if (handleMatch) query = `forHandle=${encodeURIComponent("@" + handleMatch[1])}`;
  else throw new Error("Paste the channel link, @handle or channel ID");

  const r = await fetchJson<{ items?: Channel[] }>(
    `${API}/channels?part=snippet,statistics,contentDetails&${query}&key=${key()}`,
  );
  const c = r.items?.[0];
  if (!c) throw new Error("YouTube channel not found");
  return {
    externalId: c.id,
    handle: c.snippet.customUrl || c.snippet.title,
    avatarUrl: c.snippet.thumbnails?.default?.url ?? null,
    followers: c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount ?? 0),
    uploads: c.contentDetails.relatedPlaylists.uploads,
  };
}

export async function ytPosts(uploads: string, since: Date, until: Date): Promise<PostData[]> {
  const ids: string[] = [];
  let pageToken = "";
  for (let page = 0; page < 6; page++) {
    const r = await fetchJson<{
      items?: { contentDetails: { videoId: string; videoPublishedAt?: string } }[];
      nextPageToken?: string;
    }>(
      `${API}/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploads)}&key=${key()}${
        pageToken ? `&pageToken=${pageToken}` : ""
      }`,
    );
    let reachedOld = false;
    for (const it of r.items ?? []) {
      const at = it.contentDetails.videoPublishedAt ? new Date(it.contentDetails.videoPublishedAt) : null;
      if (at && at < since) {
        reachedOld = true;
        continue;
      }
      if (at && at >= until) continue;
      ids.push(it.contentDetails.videoId);
    }
    if (reachedOld || !r.nextPageToken) break;
    pageToken = r.nextPageToken;
  }

  const out: PostData[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const r = await fetchJson<{
      items?: {
        id: string;
        snippet: { title: string; publishedAt: string; thumbnails?: Record<string, { url: string }> };
        statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
      }[];
    }>(`${API}/videos?part=snippet,statistics&id=${chunk.join(",")}&key=${key()}`);
    for (const v of r.items ?? []) {
      const at = new Date(v.snippet.publishedAt);
      if (at < since || at >= until) continue;
      const th = v.snippet.thumbnails;
      out.push({
        externalId: v.id,
        url: `https://www.youtube.com/watch?v=${v.id}`,
        caption: v.snippet.title,
        thumbnailUrl: th?.medium?.url ?? th?.default?.url ?? null,
        publishedAt: at,
        views: Number(v.statistics.viewCount ?? 0),
        likes: Number(v.statistics.likeCount ?? 0),
        comments: Number(v.statistics.commentCount ?? 0),
      });
    }
  }
  return out;
}
