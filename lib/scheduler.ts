import { getSettings } from "./settings";
import { syncAll } from "./sync";

const g = globalThis as unknown as { __aicScheduler?: boolean };

/** Runs inside the web server: checks every 10 minutes whether a sync is due. */
export function startScheduler() {
  if (g.__aicScheduler || process.env.DISABLE_SCHEDULER === "1") return;
  g.__aicScheduler = true;

  const tick = async () => {
    try {
      const s = await getSettings();
      const last = s.lastSyncAt ? Date.parse(s.lastSyncAt) : 0;
      if (Date.now() - last >= s.syncIntervalHours * 3600e3) {
        const summary = await syncAll();
        console.log(`[sync] ${summary}`);
      }
    } catch (err) {
      console.error("[sync] failed", err);
    }
  };

  setTimeout(tick, 15_000);
  setInterval(tick, 10 * 60_000);
}
