// Suit text from suits.yaml, keyed by the suit id. Built-in text stays in SURVEYOR_SKINS.
import suitsRaw from "./suits.yaml?raw";
import type { SkinTheme } from "../lib/Pixel-skins"; // type only: no runtime import of the game
import { byId, loadConfigSection, pickStrings, reportUnknownIds } from "./load";

export const SUIT_TEXT_KEYS = ["name", "unlockNote", "history", "buffLabel"] as const;
export type SuitText = Partial<Record<(typeof SUIT_TEXT_KEYS)[number], string>>;

export const SUIT_TEXT = loadConfigSection("suits", suitsRaw, (parsed, warn) =>
  byId<SuitText>(parsed, warn, (entry, w) => pickStrings(entry, SUIT_TEXT_KEYS, w)),
);

/** Built-in suits with the valid text from suits.yaml laid over them. */
export function applySuitText(builtIn: SkinTheme[]): SkinTheme[] {
  reportUnknownIds("suits", SUIT_TEXT, builtIn.map((s) => s.id));
  return builtIn.map((skin) => ({ ...skin, ...SUIT_TEXT[skin.id] }));
}
