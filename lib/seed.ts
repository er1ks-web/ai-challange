import type { Db } from "./db";
import { writeDemo } from "./demo";
import { DEFAULT_SETTINGS } from "./settings";

export const DEFAULT_PARTICIPANTS = [
  { slot: 1, name: "Player 1", color: "#338ced" },
  { slot: 2, name: "Player 2", color: "#e76624" },
];

export async function seedIfEmpty(db: Db): Promise<void> {
  const done = await db.query("select 1 from settings where key = 'initialized'");
  if (done.length) return;

  for (const p of DEFAULT_PARTICIPANTS) {
    await db.query(
      "insert into participants (slot, name, color) values ($1, $2, $3) on conflict (slot) do nothing",
      [p.slot, p.name, p.color],
    );
  }

  // Sample data so the site looks alive before any account is connected.
  await writeDemo(db, DEFAULT_SETTINGS.timezone);

  await db.query(
    "insert into settings (key, value) values ('initialized', 'true'::jsonb) on conflict do nothing",
  );
}
