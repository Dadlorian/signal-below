// Field Test lane: one Vitest worker that plays campaigns until none are left. The 12 files in field/lanes/ each call
// fieldLane(n); Vitest runs files in parallel, and each lane takes the next job by making a folder (mkdir is atomic),
// so a slow campaign never holds up the rest. Which lane plays a job never changes the trace (each campaign sets its own seed).
import { test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { runCampaign, type Mode } from "./campaign";
// @ts-ignore plain .mjs
import { fieldJobs, jobName, traceFile, brokenFile } from "./jobs.mjs";

const num = (v: string | undefined) => (v != null && v !== "" && Number.isInteger(Number(v)) ? Number(v) : undefined);

export function fieldLane(lane: number) {
  const mode: Mode = process.env.FIELD_MODE === "quick" ? "quick" : "full";
  const jobs = fieldJobs({ mode, seeds: num(process.env.FIELD_SEEDS), seed: num(process.env.GAUNTLET_SEED), persona: process.env.FIELD_PERSONA || undefined, skill: process.env.FIELD_SKILL || undefined });
  const out = path.join(process.env.GAUNTLET_OUT || path.join(process.cwd(), "out"), "field");
  const claims = path.join(out, "claims");
  test(`field lane ${lane}`, () => {
    fs.mkdirSync(claims, { recursive: true });
    for (let i = 0; i < jobs.length; i++) {
      try { fs.mkdirSync(path.join(claims, String(i))); } catch { continue; } // another lane has it
      const j = jobs[i];
      try {
        const trace = runCampaign(j.persona, j.skill, j.seed, { mode });
        fs.writeFileSync(path.join(out, traceFile(j)), JSON.stringify(trace));
      } catch (e: any) {
        fs.writeFileSync(path.join(out, brokenFile(j)), JSON.stringify({ name: jobName(j), error: String(e?.stack ?? e).split("\n").slice(0, 3).join(" | ").slice(0, 400) }));
      }
    }
  }, 15 * 60_000);
}
