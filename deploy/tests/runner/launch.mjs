// Starts Vitest: directly (the son's laptop) or inside a locked-down Docker container (the Linux server).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { TESTS_DIR, REPO_ROOT } from "./options.mjs";

// node:22-bookworm-slim, pinned by digest
const IMAGE = "node@sha256:e9f565d32859f0cbfb52125eafe8be39390f24dac302dc3cdf566e8ba3ab21ee";
const TOOLS_HELP = "The test tools are not installed yet. Run this once:  npm run gauntlet:setup   (from the game project folder), or `npm ci` inside deploy/tests.";

/** Is there at least one *.test.ts under dir (relative to deploy/tests)? */
export function hasTests(relDir) {
  const walk = (d) => {
    let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return false; }
    return ents.some((e) => e.isDirectory() ? e.name !== "node_modules" && walk(path.join(d, e.name)) : e.name.endsWith(".test.ts"));
  };
  return walk(path.join(TESTS_DIR, relDir));
}

function findVitestOnHost() {
  try {
    const pkg = createRequire(path.join(TESTS_DIR, "package.json")).resolve("vitest/package.json");
    const f = path.join(path.dirname(pkg), "vitest.mjs");
    return fs.existsSync(f) ? f : null;
  } catch { return null; }
}

/**
 * job = { src, only: string[] (globs relative to deploy/tests), outDir, label, runs, floors, seed, contained, toolsDir, env?, memory?, playtestDir? }
 * playtestDir (default <repo>/playtest) is the son's playtest folder; contained, it is mounted read-only at /w/playtest.
 * returns { status, error? }  (status = Vitest's exit code; the verdict comes from the results file, not from this)
 */
export function runVitest(job) {
  const env = {
    GAUNTLET_ONLY: job.only.join(","),
    GAUNTLET_LABEL: job.label,
    ...(job.runs != null ? { GAUNTLET_RUNS: String(job.runs) } : {}),
    ...(job.floors != null ? { GAUNTLET_FLOORS: String(job.floors) } : {}),
    ...(job.seed != null ? { GAUNTLET_SEED: String(job.seed) } : {}),
    ...(job.env ?? {}), // extra variables for one command only (field: FIELD_*); none for the other commands
  };
  fs.mkdirSync(job.outDir, { recursive: true });
  const playtest = job.playtestDir || path.join(REPO_ROOT, "playtest");
  const hasPlaytest = fs.existsSync(playtest);
  if (!job.contained) {
    if (hasPlaytest) env.PLAYTEST_DIR = playtest;
    const vitest = findVitestOnHost();
    if (!vitest) return { status: 2, error: TOOLS_HELP };
    const r = spawnSync(process.execPath, [vitest, "run", "--root", TESTS_DIR, "--silent"], {
      stdio: "inherit", env: { ...process.env, ...env, GAME_SRC: job.src, GAUNTLET_OUT: job.outDir },
    });
    return { status: r.status ?? 1 };
  }
  // contained: no network, read-only files, our tests copied to a scratch folder
  const tools = job.toolsDir || process.env.GAUNTLET_NM || path.join(os.homedir(), ".cache", "gauntlet", "node_modules");
  if (!fs.existsSync(path.join(tools, "vitest"))) return { status: 2, error: `No test tools at ${tools}. Install them once with scan/contained-install.sh.` };
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "gauntlet-run-"));
  try {
    fs.cpSync(TESTS_DIR, stage, { recursive: true, filter: (p) => { const b = path.basename(p); return b !== "node_modules" && b !== "out" && b !== "gauntlet.local.json"; } });
    fs.mkdirSync(path.join(stage, "node_modules"), { recursive: true });
    const user = typeof process.getuid === "function" ? ["-u", `${process.getuid()}:${process.getgid()}`] : [];
    const args = [
      "run", "--rm", "--network", "none", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
      ...user, "--tmpfs", "/tmp", "--memory", job.memory || "2g", "--pids-limit", "512",
      "-e", "HOME=/tmp", "-e", "CI=1", "-e", "FORCE_COLOR=0", "-e", "GAME_SRC=/w/game", "-e", "GAUNTLET_OUT=/w/out",
      ...Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]),
      ...(hasPlaytest ? ["-e", "PLAYTEST_DIR=/w/playtest", "-v", `${playtest}:/w/playtest:ro`] : []),
      "-v", `${job.src}:/w/game:ro`, "-v", `${stage}:/w/tests:ro`, "-v", `${tools}:/w/tests/node_modules:ro`, "-v", `${job.outDir}:/w/out`,
      "-w", "/w/tests", IMAGE, "node", "node_modules/vitest/vitest.mjs", "run", "--root", "/w/tests", "--configLoader", "native", "--silent",
    ];
    const r = spawnSync("docker", args, { stdio: "inherit" });
    if (r.error) return { status: 2, error: `Could not start docker: ${r.error.message}` };
    return { status: r.status ?? 1 };
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
