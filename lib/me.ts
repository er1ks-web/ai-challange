import { getParticipants, type Participant } from "./challenge";
import { num, q } from "./db";

export const PLAYER_COOKIE = "aic_player";

/**
 * Single-player mode: the site belongs to one player. It's the participant that has
 * connected accounts (most first), then one that was already picked, then Player 1.
 * The two-player version is kept on the "two-player" git branch.
 */
export async function getSoloPlayer(): Promise<Participant> {
  const ps = await getParticipants();
  const counts = await q<{ participant_id: number; n: string }>(
    "select participant_id, count(*) as n from connections group by participant_id",
  );
  const n = (id: number) => num(counts.find((c) => c.participant_id === id)?.n);
  return [...ps].sort(
    (a, b) => n(b.id) - n(a.id) || Number(!!b.claimed_at) - Number(!!a.claimed_at) || a.slot - b.slot,
  )[0];
}

export async function getMe(): Promise<Participant | null> {
  return getSoloPlayer();
}

export async function requireMe(): Promise<Participant> {
  return getSoloPlayer();
}
