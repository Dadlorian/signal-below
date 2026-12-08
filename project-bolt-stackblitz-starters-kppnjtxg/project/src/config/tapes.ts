// Signal tape text from tapes.yaml, keyed by the tape id. Built-in text stays in SIGNAL_TAPES_DB.
import tapesRaw from "./tapes.yaml?raw";
import type { SignalTape } from "../lib/deep-signal-engine"; // type only: no runtime import of the game
import { byId, loadConfigSection, pickStrings, reportUnknownIds } from "./load";

export const TAPE_TEXT_KEYS = ["title", "transcript"] as const;
export type TapeText = Partial<Record<(typeof TAPE_TEXT_KEYS)[number], string>>;

export const TAPE_TEXT = loadConfigSection("tapes", tapesRaw, (parsed, warn) =>
  byId<TapeText>(parsed, warn, (entry, w) => pickStrings(entry, TAPE_TEXT_KEYS, w)),
);

/** Built-in tapes with the valid text from tapes.yaml laid over them. */
export function applyTapeText(builtIn: SignalTape[]): SignalTape[] {
  reportUnknownIds("tapes", TAPE_TEXT, builtIn.map((t) => t.id));
  return builtIn.map((tape) => ({ ...tape, ...TAPE_TEXT[tape.id] }));
}
