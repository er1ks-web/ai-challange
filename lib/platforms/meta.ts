export const PLATFORMS = ["tiktok", "instagram", "youtube"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABEL: Record<Platform, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
};

export function isPlatform(p: string): p is Platform {
  return (PLATFORMS as readonly string[]).includes(p);
}

export type Profile = {
  externalId: string;
  handle: string;
  avatarUrl: string | null;
  followers: number | null;
};

export type PostData = {
  externalId: string;
  url: string | null;
  caption: string | null;
  thumbnailUrl: string | null;
  publishedAt: Date;
  views: number;
  likes: number;
  comments: number;
};

export async function fetchJson<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const b = body as Record<string, unknown> | null;
    const err = b && typeof b === "object" ? (b.error as Record<string, unknown> | string | undefined) : undefined;
    const msg =
      (typeof err === "object" && err && (err.message as string)) ||
      (typeof err === "string" ? err : "") ||
      (b && typeof b === "object" && (b.error_description as string)) ||
      (b && typeof b === "object" && (b.error_message as string)) ||
      `${res.status} ${res.statusText}`;
    throw new Error(`${msg}`);
  }
  return body as T;
}
