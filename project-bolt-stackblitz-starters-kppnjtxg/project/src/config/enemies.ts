// Enemy codex text from enemies.yaml, keyed by the enemy id. Built-in text stays in ENEMY_LORE_CODEX.
import enemiesRaw from "./enemies.yaml?raw";
import type { EnemyClassId, EnemyLoreEntry } from "../lib/deep-signal-engine"; // type only: no runtime import of the game
import { byId, loadConfigSection, pickStrings, reportUnknownIds } from "./load";

export const ENEMY_TEXT_KEYS = ["title", "role", "abilityName", "lore", "combatIntel"] as const;
export type EnemyText = Partial<Record<(typeof ENEMY_TEXT_KEYS)[number], string>>;

export const ENEMY_TEXT = loadConfigSection("enemies", enemiesRaw, (parsed, warn) =>
  byId<EnemyText>(parsed, warn, (entry, w) => pickStrings(entry, ENEMY_TEXT_KEYS, w)),
);

/** Built-in enemy codex with the valid text from enemies.yaml laid over it (same shape: a record by id). */
export function applyEnemyText(builtIn: Record<EnemyClassId, EnemyLoreEntry>): Record<EnemyClassId, EnemyLoreEntry> {
  const ids = Object.keys(builtIn) as EnemyClassId[];
  reportUnknownIds("enemies", ENEMY_TEXT, ids);
  const out = { ...builtIn };
  for (const id of ids) out[id] = { ...builtIn[id], ...(ENEMY_TEXT as Record<string, EnemyText>)[id] };
  return out;
}
