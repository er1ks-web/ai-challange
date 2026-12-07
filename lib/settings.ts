import { q } from "./db";

export type Weights = { view: number; like: number; comment: number; follower: number };

export type Settings = {
  weights: Weights;
  startAt: string | null; // exact moment the challenge started (ISO)
  durationDays: number;
  timezone: string;
  syncIntervalHours: number;
  demoStart: string | null;
  /** Followers each account had on the start day, typed in by hand (for a start date in the past). */
  startFollowers: Partial<Record<"tiktok" | "instagram" | "youtube", number>>;
  lastSyncAt: string | null;
  lastSyncSummary: string | null;
};

export const DEFAULT_WEIGHTS: Weights = { view: 1, like: 5, comment: 20, follower: 100 };

export const DEFAULT_SETTINGS: Settings = {
  weights: DEFAULT_WEIGHTS,
  startAt: null,
  durationDays: 30,
  timezone: "Europe/Riga",
  syncIntervalHours: 3,
  demoStart: null,
  startFollowers: {},
  lastSyncAt: null,
  lastSyncSummary: null,
};

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>("select key, value from settings");
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  const s = out as Settings;
  s.weights = { ...DEFAULT_WEIGHTS, ...(s.weights || {}) };
  s.startFollowers = s.startFollowers || {};
  return s;
}

export async function setSettings(patch: Partial<Settings>): Promise<void> {
  for (const [key, value] of Object.entries(patch)) {
    await q(
      `insert into settings (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value`,
      [key, JSON.stringify(value ?? null)],
    );
  }
}
