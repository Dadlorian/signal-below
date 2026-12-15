// THE GAUNTLET runner. Plain Node: works the same on Windows 11 and Linux. No shell scripts.
//   npm run gauntlet                    run every check on the game files you have right now
//   npm run gauntlet -- --ref 891e961   run them on any saved version (a git commit, tag or branch)
//   npm run gauntlet -- --contained     (Linux server) run inside a locked-down Docker container, no network
// Anything after the flags goes to Vitest, e.g.  npm run gauntlet -- foundation
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TESTS = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TESTS, "..", "..");
const GAME = path.join("project-bolt-stackblitz-starters-kppnjtxg", "project");

const args = process.argv.slice(2);
let ref = null, contained = false;
const pass = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--ref") ref = args[++i];
  else if (args[i] === "--contained") contained = true;
  else pass.push(args[i]);
}

const run = (cmd, a, opts = {}) => spawnSync(cmd, a, { stdio: "inherit", ...opts });
const git = (a, opts = {}) => spawnSync("git", ["-C", ROOT, ...a], { encoding: "utf8", ...opts });

let tmp = null, worktree = null;
function cleanup() {
  if (worktree) { git(["worktree", "remove", "--force", worktree]); git(["worktree", "prune"]); }
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
}
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(130));

let gameRoot = ROOT, label = "your files right now";
if (ref) {
  const ok = git(["rev-parse", "--verify", "--quiet", ref + "^{commit}"]);
  if (ok.status !== 0) { console.error(`Gauntlet: I can't find "${ref}" in git.`); process.exit(2); }
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gauntlet-"));
  worktree = path.join(tmp, "game");
  const add = git(["worktree", "add", "--detach", worktree, ref]);
  if (add.status !== 0) { console.error(add.stderr); process.exit(2); }
  gameRoot = worktree;
  label = `${ref} (${git(["rev-parse", "--short", ref]).stdout.trim()})`;
}
const gameSrc = path.join(gameRoot, GAME, "src");
console.log(`Gauntlet: game code = ${label}`);

if (!contained) {
  const vitest = path.join(TESTS, "node_modules", "vitest", "vitest.mjs");
  if (!fs.existsSync(vitest)) { console.error("Gauntlet: the test tools are not installed. In this folder run:  npm install"); process.exit(2); }
  const r = run(process.execPath, [vitest, "run", "--root", TESTS, ...pass], { env: { ...process.env, GAME_SRC: gameSrc } });
  process.exit(r.status ?? 1);
}

// --contained: copy only what is needed into a scratch folder, mount it read-only, no network.
const nm = process.env.GAUNTLET_NM || path.join(os.homedir(), ".cache", "gauntlet", "node_modules");
if (!fs.existsSync(path.join(nm, "vitest"))) { console.error(`Gauntlet: no scanned tools at ${nm}. Install them with scan/contained-install.sh --project deploy/tests --keep first.`); process.exit(2); }
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "gauntlet-run-"));
const prevCleanup = cleanup;
process.on("exit", () => fs.rmSync(scratch, { recursive: true, force: true }));
fs.cpSync(gameSrc, path.join(scratch, "game", "src"), { recursive: true });
fs.cpSync(TESTS, path.join(scratch, "tests"), { recursive: true, filter: (p) => !p.includes(`${path.sep}node_modules`) });
fs.mkdirSync(path.join(scratch, "tests", "node_modules"), { recursive: true });
const uid = typeof process.getuid === "function" ? [`${process.getuid()}:${process.getgid()}`] : [];
const r = run("docker", [
  "run", "--rm", "--network", "none", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
  ...(uid.length ? ["-u", uid[0]] : []), "--tmpfs", "/tmp", "--memory", "2g", "--pids-limit", "512",
  "-e", "HOME=/tmp", "-e", "CI=1", "-e", "FORCE_COLOR=0", "-e", "GAME_SRC=/w/game/src",
  "-v", `${scratch}:/w:ro`, "-v", `${nm}:/w/tests/node_modules:ro`, "-w", "/w/tests",
  "node:22-bookworm-slim", "node", "node_modules/vitest/vitest.mjs", "run", "--root", "/w/tests", "--configLoader", "native", ...pass,
]);
process.exit(r.status ?? 1);
