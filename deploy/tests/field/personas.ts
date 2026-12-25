// FIELD TEST skill model (our tool, not his game). See field/DESIGN.md section 2.
// The player types (rusher, careful, collector, grinder, masher) now live one per file in playtest/players/ (his
// playground; loaded by field/plugins.ts) and their town helpers in field/kit.ts. Same code as before, moved.
// After Holmgård, Green, Liapis, Togelius 2018 ("Automated Playtesting with Procedural Personas"): a few archetypal
// players chosen by designer intuition. Each one is built on a bot from bots/bots.ts (imported, not copied).
// The skill model's SHAPE (reaction delay, aim precision, actions per second) is after Isaksen, Nealen et al. 2018;
// the NUMBERS are our own assumptions.
import { IDLE, type Input } from "../lib/drive";
import { makeRandom } from "../lib/setup";
export { powerOf, type TownAction, type Player as Persona } from "./kit";

export type PersonaName = string;
export type SkillName = "new" | "good";
export const SKILLS: SkillName[] = ["new", "good"];

/** Isaksen-style motor skill. Our assumptions (DESIGN.md "Skill model"). */
export const SKILL_MODEL: Record<SkillName, { reactionMs: number; aimSdDeg: number; aps: number }> = {
  new: { reactionMs: 300, aimSdDeg: 20, aps: 4 },
  good: { reactionMs: 150, aimSdDeg: 6, aps: 8 },
};
export const skillIndex = (s: SkillName) => SKILLS.indexOf(s);

// ---------- skill wrapper ----------
/** Gaussian noise from our own random stream (Box-Muller). */
function gauss(rnd: () => number): number { const u = Math.max(1e-12, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/**
 * Wraps a bot's input with the skill model:
 * - reaction delay: the input applied now is the one decided `delay` frames ago (ring buffer). Flushed on a new floor.
 * - aim error: the look angle is turned by a Gaussian angle, drawn again on each new attack press.
 * - actions per second: attack/guard/dodge may change state only when 1000/aps ms passed since the last change
 *   (changes in the same frame count as one action); otherwise the last state is held. Movement is never limited.
 * `rnd` is the campaign's skill-noise stream (makeRandom(seed * 31 + skillIndex)), never Math.random.
 */
export class SkillHands {
  readonly delayFrames: number; readonly aimSdRad: number; readonly minGapMs: number;
  private buf: Input[] = []; private head = 0; private floor = -1;
  private held = { attack: false, guard: false, dodge: false }; private lastChangeMs = -Infinity; private nowMs = 0; private aimRad = 0;
  constructor(skill: SkillName, private rnd: () => number, frameMs = 16) {
    const m = SKILL_MODEL[skill];
    this.delayFrames = Math.round(m.reactionMs / frameMs);
    this.aimSdRad = (m.aimSdDeg * Math.PI) / 180;
    this.minGapMs = 1000 / m.aps;
  }
  /** call at every run start */
  reset() { this.floor = -1; this.held = { attack: false, guard: false, dodge: false }; this.lastChangeMs = -Infinity; this.aimRad = 0; }
  apply(run: any, decided: Input, frameMs = 16): Input {
    this.nowMs += frameMs;
    if (run.roomIndex !== this.floor) { this.floor = run.roomIndex; this.buf = Array.from({ length: this.delayFrames + 1 }, () => ({ ...IDLE })); this.head = 0; }
    this.buf[this.head] = decided;
    this.head = (this.head + 1) % this.buf.length;
    const seen = this.buf[this.head]!; // the oldest entry = decided delayFrames ago
    const want = { attack: !!seen.attack, guard: !!seen.guard, dodge: !!seen.dodge };
    const changes = want.attack !== this.held.attack || want.guard !== this.held.guard || want.dodge !== this.held.dodge;
    if (changes && this.nowMs - this.lastChangeMs >= this.minGapMs) {
      if (want.attack && !this.held.attack) this.aimRad = gauss(this.rnd) * this.aimSdRad;
      this.held = want; this.lastChangeMs = this.nowMs;
    }
    const c = Math.cos(this.aimRad), s = Math.sin(this.aimRad);
    return { ...seen, lookX: seen.lookX * c - seen.lookY * s, lookY: seen.lookX * s + seen.lookY * c, attack: this.held.attack, guard: this.held.guard, dodge: this.held.dodge };
  }
}
export const skillNoise = (seed: number, skill: SkillName) => makeRandom(seed * 31 + skillIndex(skill));
