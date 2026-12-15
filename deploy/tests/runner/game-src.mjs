// Chooses which game code to test: the working copy, a git ref (temporary worktree), or any src folder.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO_ROOT, GAME_REL } from "./options.mjs";

export const git = (args) => spawnSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" });

const worktrees = [];
let hooked = false;
export function cleanupWorktrees() {
  while (worktrees.length) {
    const wt = worktrees.pop();
    git(["worktree", "remove", "--force", wt]);
    try { fs.rmSync(wt, { recursive: true, force: true }); } catch { /* already gone */ }
  }
  git(["worktree", "prune"]);
}
function hook() {
  if (hooked) return;
  hooked = true;
  process.on("exit", cleanupWorktrees);
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(130));
}

/** spec: null/"here" = working copy, "ref:X", or "dir:PATH". Returns { src, label, id } or { error }. */
export function resolveSource(spec) {
  const defaultSrc = path.join(REPO_ROOT, GAME_REL, "src");
  if (!spec || spec.kind === "here") {
    return fs.existsSync(defaultSrc) ? { src: defaultSrc, label: "here", pretty: "your files right now" } : { error: `I can't find the game at ${defaultSrc}` };
  }
  if (spec.kind === "dir") {
    const src = path.resolve(spec.value);
    if (!fs.existsSync(path.join(src, "lib"))) return { error: `"${src}" does not look like the game's src folder (no lib/ inside)` };
    return { src, label: "src", pretty: `folder ${src}` };
  }
  // git ref
  hook();
  git(["worktree", "prune"]);
  const v = git(["rev-parse", "--verify", "--quiet", `${spec.value}^{commit}`]);
  if (v.status !== 0) return { error: `I can't find "${spec.value}" in git.` };
  const sha = v.stdout.trim();
  const wt = path.join(os.tmpdir(), `gauntlet-${sha.slice(0, 8)}-${process.pid}-${worktrees.length}`);
  const add = git(["worktree", "add", "--detach", wt, sha]);
  if (add.status !== 0) return { error: `git could not check out ${spec.value}: ${add.stderr.trim()}` };
  worktrees.push(wt);
  const src = path.join(wt, GAME_REL, "src");
  if (!fs.existsSync(src)) return { error: `${spec.value} has no game src folder` };
  return { src, label: sha.slice(0, 8), pretty: `${spec.value} (${sha.slice(0, 8)})` };
}

/** Turn a compare word into a source spec: "here", an existing folder, otherwise a git ref. */
export function specFromWord(w) {
  if (!w || w === "here") return { kind: "here" };
  if (fs.existsSync(w) && fs.statSync(w).isDirectory()) return { kind: "dir", value: w };
  return { kind: "ref", value: w };
}
