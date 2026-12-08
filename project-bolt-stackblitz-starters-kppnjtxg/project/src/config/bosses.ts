// Boss text from bosses.yaml, keyed by the boss archetype. Built-in text stays in BOSS_ROSTER.
import bossesRaw from "./bosses.yaml?raw";
import type { BossSpec } from "../lib/deep-signal-engine"; // type only: no runtime import of the game
import { byId, loadConfigSection, pickStrings, reportUnknownIds } from "./load";

export const BOSS_TEXT_KEYS = ["name", "title", "abilityLabel"] as const;
export type BossText = Partial<Record<(typeof BOSS_TEXT_KEYS)[number], string>>;

export const BOSS_TEXT = loadConfigSection("bosses", bossesRaw, (parsed, warn) =>
  byId<BossText>(parsed, warn, (entry, w) => pickStrings(entry, BOSS_TEXT_KEYS, w)),
);

/** Built-in bosses with the valid text from bosses.yaml laid over them. */
export function applyBossText(builtIn: BossSpec[]): BossSpec[] {
  reportUnknownIds("bosses", BOSS_TEXT, builtIn.map((b) => b.archetype));
  return builtIn.map((spec) => ({ ...spec, ...BOSS_TEXT[spec.archetype] }));
}
