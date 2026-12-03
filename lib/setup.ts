import { getDb, q } from "./db";
import { getParticipants, type Participant } from "./challenge";
import { clearDemo } from "./demo";
import { PLATFORMS } from "./platforms/meta";
import { getSettings, setSettings } from "./settings";
import { syncAll } from "./sync";

export type SetupStatus = {
  participant: Participant;
  profile: boolean;
  accounts: boolean;
  connected: boolean;
  connectedCount: number;
  ready: boolean;
  stepsDone: number; // out of 4
};

export async function getSetupStatuses(): Promise<SetupStatus[]> {
  const participants = await getParticipants();
  const conns = await q<{ participant_id: number; platform: string; status: string }>(
    "select participant_id, platform, status from connections",
  );
  return participants.map((p) => {
    const mine = conns.filter((c) => c.participant_id === p.id);
    const connectedCount = PLATFORMS.filter((pl) => mine.some((c) => c.platform === pl)).length;
    const connected = connectedCount === PLATFORMS.length;
    const profile = !!p.claimed_at && p.profile_done;
    const accounts = p.accounts_done;
    const ready = !!p.ready_at && profile && accounts && connected;
    return {
      participant: p,
      profile,
      accounts,
      connected,
      connectedCount,
      ready,
      stepsDone: [profile, accounts, connected, ready].filter(Boolean).length,
    };
  });
}

/** Starts the challenge the moment both players have finished setup. Returns true if it started. */
export async function startIfEveryoneReady(): Promise<boolean> {
  const s = await getSettings();
  if (s.startAt) return false;
  const statuses = await getSetupStatuses();
  if (statuses.length < 2 || !statuses.every((x) => x.ready)) return false;
  await startChallengeNow();
  return true;
}

export async function startChallengeNow(): Promise<void> {
  await clearDemo(await getDb());
  await setSettings({ startAt: new Date().toISOString() });
  // Record everyone's starting followers in the background.
  void syncAll().catch((err) => console.error("[sync] after start failed", err));
}
