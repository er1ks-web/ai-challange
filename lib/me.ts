import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getParticipants, type Participant } from "./challenge";

export const PLAYER_COOKIE = "aic_player";

/** The player using this browser (picked on the "Who are you?" page). */
export async function getMe(): Promise<Participant | null> {
  const id = Number((await cookies()).get(PLAYER_COOKIE)?.value);
  if (!id) return null;
  return (await getParticipants()).find((p) => p.id === id && p.claimed_at) ?? null;
}

export async function requireMe(): Promise<Participant> {
  const me = await getMe();
  if (!me) redirect("/welcome");
  return me;
}
