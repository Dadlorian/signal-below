// Field Test lane: one Vitest worker that plays campaigns until none are left. The 12 files in field/lanes/ each call
// fieldLane(n); Vitest runs files in parallel, and each lane takes the next job by making a folder (mkdir is atomic),
// so a slow campaign never holds up the rest. Which lane plays a job never changes the trace (each campaign sets its own seed).
// The players come from playtest/players/ (field/plugins.ts). Without FIELD_TRIP the job list is fieldJobs (today's
// Field Test, unchanged); with FIELD_TRIP=<area> it is that field trip's plan, and one lane writes out/field/plan.json.
import { test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { runCampaign, type Mode } from "./campaign";
import { loadAll, summary, tripPlan } from "./plugins";
// @ts-ignore plain .mjs
import { fieldJobs, jobName, traceFile, brokenFile } from "./jobs.mjs";

const num = (v: string | undefined) => (v != null && v !== "" && Number.isInteger(Number(v)) ? Number(v) : undefined);

/** the lane that makes claims/<name> first writes the file (the others skip it) */
function writeOnce(out: string, claims: string, name: string, data: unknown) {
  try { fs.mkdirSync(path.join(claims, name)); } catch { return; }
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(data, null, 1) + "\n");
}

export function fieldLane(lane: number) {
  const mode: Mode = process.env.FIELD_MODE === "quick" ? "quick" : "full";
  const trip = process.env.FIELD_TRIP || "";
  const out = path.join(process.env.GAUNTLET_OUT || path.join(process.cwd(), "out"), "field");
  const claims = path.join(out, "claims");
  test(`field lane ${lane}`, async () => {
    fs.mkdirSync(claims, { recursive: true });
    const L = await loadAll();
    writeOnce(out, claims, "plugins", summary(L));
    let jobs: { persona: string; skill: string; seed: number }[];
    let area: any = undefined, budget: any = undefined;
    if (trip) {
      const plan = tripPlan(L, trip, mode, { seeds: num(process.env.FIELD_SEEDS), seed: num(process.env.GAUNTLET_SEED), persona: process.env.FIELD_PERSONA || undefined });
      writeOnce(out, claims, "plan", plan);
      jobs = plan.jobs;
      area = { name: trip, start: plan.start, stopAt: plan.stopAt };
      budget = plan.budget;
    } else {
      jobs = fieldJobs({ mode, seeds: num(process.env.FIELD_SEEDS), seed: num(process.env.GAUNTLET_SEED), persona: process.env.FIELD_PERSONA || undefined, skill: process.env.FIELD_SKILL || undefined });
    }
    for (let i = 0; i < jobs.length; i++) {
      try { fs.mkdirSync(path.join(claims, String(i))); } catch { continue; } // another lane has it
      const j = jobs[i]!;
      try {
        const player = L.players[j.persona];
        if (!player) throw new Error(`players/${j.persona}.ts is missing or BROKEN`);
        const trace = runCampaign(j.persona, j.skill as any, j.seed, { mode, player, ...(area ? { area, budget } : {}) });
        fs.writeFileSync(path.join(out, traceFile(j)), JSON.stringify(trace));
      } catch (e: any) {
        fs.writeFileSync(path.join(out, brokenFile(j)), JSON.stringify({ name: jobName(j), error: String(e?.stack ?? e).split("\n").slice(0, 3).join(" | ").slice(0, 400) }));
      }
    }
  }, 15 * 60_000);
}
