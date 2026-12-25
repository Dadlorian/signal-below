// Field Test: which campaigns to play (plain .mjs, no game code). Used by gauntlet.mjs on the host (to know how many
// traces to expect) and by the lane files inside the container (to share the work). Same options = same list, same order.
export const PERSONAS = ["rusher", "careful", "collector", "grinder"];
export const BASELINE = "masher";
export const ALL_PERSONAS = [...PERSONAS, BASELINE];
export const SKILLS = ["new", "good"];
export const DEFAULT_SEED = 2000;
export const LANES = 12; // field/lanes/lane-01..12.test.ts: Vitest runs each file in its own worker, so up to 12 campaigns at once

/** opts = { mode: "quick"|"full", seeds?: n, seed?: n, persona?: name, skill?: name } -> [{ persona, skill, seed }] */
export function fieldJobs(opts = {}) {
  const mode = opts.mode === "quick" ? "quick" : "full";
  const seeds = opts.seeds ?? (mode === "quick" ? 1 : 3);
  const first = opts.seed ?? DEFAULT_SEED;
  let pairs = mode === "quick"
    ? PERSONAS.map((p) => [p, "good"])
    : [...PERSONAS.flatMap((p) => SKILLS.map((s) => [p, s])), [BASELINE, "good"]];
  if (opts.persona) pairs = pairs.some(([p]) => p === opts.persona) ? pairs.filter(([p]) => p === opts.persona) : [[opts.persona, opts.skill ?? "good"]];
  if (opts.skill) pairs = pairs.some(([, s]) => s === opts.skill) ? pairs.filter(([, s]) => s === opts.skill) : [...new Set(pairs.map(([p]) => p))].map((p) => [p, opts.skill]);
  const jobs = [];
  // good skill first and careful first: those campaigns go deepest and take longest, so they start early
  const weight = ([p, s]) => (s === "good" ? 0 : 10) + ["careful", "rusher", "collector", "grinder", "masher"].indexOf(p);
  pairs.sort((a, b) => weight(a) - weight(b));
  for (let i = 0; i < seeds; i++) for (const [persona, skill] of pairs) jobs.push({ persona, skill, seed: first + i });
  return jobs;
}
export const jobName = (j) => `${j.persona}-${j.skill}-${j.seed}`;
export const traceFile = (j) => `trace-${jobName(j)}.json`;
export const brokenFile = (j) => `broken-${jobName(j)}.json`;
