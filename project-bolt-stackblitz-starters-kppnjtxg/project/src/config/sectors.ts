// Sector text from sectors.yaml, keyed by the biome id. Built-in text stays in BIOMES.
import sectorsRaw from "./sectors.yaml?raw";
import type { BiomeDefinition } from "../lib/deep-signal-engine"; // type only: no runtime import of the game
import { byId, loadConfigSection, pickStrings, reportUnknownIds } from "./load";

export const SECTOR_TEXT_KEYS = ["name", "ambientNote"] as const;
export type SectorText = Partial<Record<(typeof SECTOR_TEXT_KEYS)[number], string>>;

export const SECTOR_TEXT = loadConfigSection("sectors", sectorsRaw, (parsed, warn) =>
  byId<SectorText>(parsed, warn, (entry, w) => pickStrings(entry, SECTOR_TEXT_KEYS, w)),
);

/** Built-in sectors with the valid text from sectors.yaml laid over them. */
export function applySectorText(builtIn: BiomeDefinition[]): BiomeDefinition[] {
  reportUnknownIds("sectors", SECTOR_TEXT, builtIn.map((b) => b.id));
  return builtIn.map((biome) => ({ ...biome, ...SECTOR_TEXT[biome.id] }));
}
