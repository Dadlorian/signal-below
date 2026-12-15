// The one object every check receives. Whole-module imports: an export missing from an old version is undefined, not a crash.
import * as E from "@game/lib/deep-signal-engine";
import * as S from "@game/lib/deep-signal-store";
import * as chest from "@game/lib/chest-loot";
import * as mimic from "@game/lib/mimic";
import { useSeed } from "./setup";
import * as drive from "./drive";
import { problems } from "./invariants";

export interface Game {
  E: typeof E;
  S: typeof S;
  chest: typeof chest;
  mimic: typeof mimic;
  useSeed: typeof useSeed;
  drive: typeof drive;
  problems: typeof problems;
  /** true when the game version has this export (looked up in E, S, chest, mimic) */
  has(name: string): boolean;
}

export const game: Game = {
  E, S, chest, mimic, useSeed, drive, problems,
  has: (name) => [E, S, chest, mimic].some((m) => (m as any)[name] !== undefined),
};
