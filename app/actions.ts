"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getParticipants } from "@/lib/challenge";
import { PLAYER_COLORS } from "@/lib/colors";
import { getDb, q } from "@/lib/db";
import { clearDemo, writeDemo } from "@/lib/demo";
import { PLAYER_COOKIE, requireMe } from "@/lib/me";
import { isPlatform } from "@/lib/platforms/meta";
import { ytConfigured, ytFindChannel } from "@/lib/platforms/youtube";
import { DEFAULT_WEIGHTS, getSettings, setSettings } from "@/lib/settings";
import { startChallengeNow, startIfEveryoneReady } from "@/lib/setup";
import { saveConnection, syncAll, syncConnection } from "@/lib/sync";
import { addDays, dayKey, zonedLocalToDate } from "@/lib/time";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const posNum = (f: FormData, k: string, fallback: number) => {
  const n = Number(f.get(k));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

function done(path: string, msg?: string): never {
  revalidatePath("/", "layout");
  redirect(msg ? `${path}${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}` : path);
}

/* ---------- Who are you ---------- */

export async function choosePlayer(f: FormData) {
  const id = Number(f.get("participant"));
  const p = (await getParticipants()).find((x) => x.id === id);
  if (!p) redirect("/welcome");
  if (!p.claimed_at) await q("update participants set claimed_at = now() where id = $1", [id]);
  (await cookies()).set(PLAYER_COOKIE, String(id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !(process.env.APP_URL ?? "").startsWith("http://"),
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  done(p.profile_done ? "/" : "/setup");
}

export async function switchPlayer() {
  (await cookies()).delete(PLAYER_COOKIE);
  redirect("/welcome");
}

/* ---------- Setup (each player does their own) ---------- */

export async function saveProfile(f: FormData) {
  const me = await requireMe();
  const name = str(f, "name").slice(0, 40);
  if (!name) done("/setup", "Pick a name first");
  const others = (await getParticipants()).filter((p) => p.id !== me.id);
  let color = str(f, "color");
  if (!PLAYER_COLORS.some(([hex]) => hex === color) || others.some((o) => o.color === color)) color = me.color;
  const avatar = str(f, "avatar");
  let avatarUrl = me.avatar_url;
  if (avatar === "remove") avatarUrl = null;
  else if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) && avatar.length < 400_000) avatarUrl = avatar;
  await q("update participants set name=$2, color=$3, avatar_url=$4, profile_done=true, claimed_at=coalesce(claimed_at, now()) where id=$1", [me.id, name, color, avatarUrl]);
  done("/setup", "Profile saved");
}

export async function setAccountsDone(f: FormData) {
  const me = await requireMe();
  const value = str(f, "value") === "true";
  await q("update participants set accounts_done=$2 where id=$1", [me.id, value]);
  if (!value) await q("update participants set ready_at=null where id=$1", [me.id]);
  done("/setup");
}

export async function setReady(f: FormData) {
  const me = await requireMe();
  const value = str(f, "value") === "true";
  await q("update participants set ready_at=$2 where id=$1", [me.id, value ? new Date().toISOString() : null]);
  if (value && (await startIfEveryoneReady())) done("/", "Both players are ready. The challenge has started!");
  done("/setup");
}

export async function connectYouTube(f: FormData) {
  const me = await requireMe();
  const input = str(f, "channel");
  if (!ytConfigured()) redirect(`/setup?error=${encodeURIComponent("YouTube isn't set up on the site yet")}`);
  let id: number;
  try {
    const ch = await ytFindChannel(input);
    id = await saveConnection(me.id, "youtube", ch, {}, { uploads: ch.uploads });
  } catch (err) {
    redirect(`/setup?error=${encodeURIComponent(err instanceof Error ? err.message : String(err))}`);
  }
  await syncConnection(id);
  done("/setup", "YouTube connected");
}

export async function disconnect(f: FormData) {
  const me = await requireMe();
  const platform = str(f, "platform");
  if (isPlatform(platform)) {
    await q("delete from connections where participant_id=$1 and platform=$2", [me.id, platform]);
    await q("update participants set ready_at=null where id=$1", [me.id]);
  }
  done("/setup");
}

export async function syncOne(f: FormData) {
  await requireMe();
  const r = await syncConnection(Number(f.get("connection")));
  revalidatePath("/", "layout");
  redirect(r.ok ? "/setup?msg=Updated" : `/setup?error=${encodeURIComponent(r.error ?? "Update failed")}`);
}

/* ---------- Admin ---------- */

export async function saveChallenge(f: FormData) {
  const tz = str(f, "timezone") || "Europe/Riga";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    done("/admin", `Unknown time zone: ${tz}`);
  }
  await setSettings({
    durationDays: Math.max(1, Math.min(365, Math.round(posNum(f, "durationDays", 30)))),
    timezone: tz,
    syncIntervalHours: Math.max(1, Math.min(24, posNum(f, "syncIntervalHours", 3))),
  });
  done("/admin", "Challenge settings saved");
}

export async function startNow() {
  await startChallengeNow();
  done("/", "The challenge has started!");
}

/**
 * Sets when the challenge started. It can be in the past: posts published since then are
 * pulled in on the next update. Connected accounts are never touched.
 */
export async function setStart(f: FormData) {
  const back = str(f, "back") || "/admin";
  const s = await getSettings();
  const start = zonedLocalToDate(str(f, "start"), s.timezone);
  if (!start) done(back, "Pick a start date and time");
  const end = new Date(start.getTime() + s.durationDays * 864e5);
  if (end.getTime() <= Date.now()) {
    done(back, `That start date is more than ${s.durationDays} days ago, so the challenge would already be over`);
  }
  await clearDemo(await getDb());
  // Daily snapshots from before the new start no longer belong to the challenge.
  await q("delete from snapshots where is_demo = false and day < $1", [dayKey(start, s.timezone)]);
  await q("delete from snapshots where is_demo = false and day >= $1", [addDays(dayKey(end, s.timezone), 1)]);
  await setSettings({ startAt: start.toISOString() });
  await syncAll();
  done(back, start.getTime() > Date.now() ? "Start date saved" : "Challenge started. Posts since the start date are pulled in.");
}

export async function saveStartFollowers(f: FormData) {
  const out: Record<string, number> = {};
  for (const pl of ["tiktok", "instagram", "youtube"]) {
    const raw = str(f, pl).replace(/[\s,]/g, "");
    if (raw === "") continue;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) out[pl] = Math.round(n);
  }
  await setSettings({ startFollowers: out });
  done("/admin", "Starting followers saved");
}

/** Clears the start date and the daily history. Connected accounts and posts stay. */
export async function resetChallenge() {
  await setSettings({ startAt: null });
  await q("delete from snapshots where is_demo = false");
  await q("update participants set ready_at = null");
  done("/admin", "Challenge reset. Your connected accounts are kept.");
}

/** Clears the profile only. Connected accounts are kept. */
export async function resetPlayer(f: FormData) {
  const id = Number(f.get("participant"));
  await q(
    "update participants set name='Player ' || slot, avatar_url=null, claimed_at=null, profile_done=false, accounts_done=false, ready_at=null where id=$1",
    [id],
  );
  done("/admin", "Player reset. They can set up again from the start.");
}

export async function saveWeights(f: FormData) {
  await setSettings({
    weights: {
      view: posNum(f, "view", DEFAULT_WEIGHTS.view),
      like: posNum(f, "like", DEFAULT_WEIGHTS.like),
      comment: posNum(f, "comment", DEFAULT_WEIGHTS.comment),
      follower: posNum(f, "follower", DEFAULT_WEIGHTS.follower),
    },
  });
  done("/admin", "Points saved");
}

export async function resetWeights() {
  await setSettings({ weights: DEFAULT_WEIGHTS });
  done("/admin", "Points reset to Balanced");
}

export async function syncNow(f: FormData) {
  const summary = await syncAll();
  done(str(f, "back") || "/admin", summary);
}

export async function loadSampleData() {
  const s = await getSettings();
  await writeDemo(await getDb(), s.timezone);
  done("/admin", "Sample data loaded");
}

export async function clearSampleData() {
  await clearDemo(await getDb());
  done("/admin", "Sample data cleared");
}
