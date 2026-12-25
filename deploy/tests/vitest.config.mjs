// The Gauntlet's Vitest settings. Our file, not his. Started only by gauntlet.mjs, which sets the GAUNTLET_* / GAME_SRC variables.
import { defineConfig } from "vitest/config";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const GAME_SRC = process.env.GAME_SRC || path.join(here, "..", "..", "project-bolt-stackblitz-starters-kppnjtxg", "project", "src");
const PLAYTEST = process.env.PLAYTEST_DIR || path.join(here, "..", "..", "playtest");
const only = (process.env.GAUNTLET_ONLY || "checks/**/*.test.ts").split(",").map((s) => s.trim()).filter(Boolean);

export default defineConfig({
  cacheDir: process.env.VITE_CACHE_DIR || path.join(os.tmpdir(), "gauntlet-vite-cache"),
  // @field/kit is the one module the playtest/ files import; @playtest is his folder (players, measures, areas)
  resolve: { alias: { "@game": GAME_SRC, "@field": path.join(here, "field"), "@playtest": PLAYTEST } },
  server: { fs: { strict: false } },
  test: {
    environment: "node",
    include: only,
    exclude: ["node_modules/**"],
    setupFiles: ["./lib/setup.ts"],
    passWithNoTests: false,
    testTimeout: 60000, // the fuzz check runs 40 x 600 frames; a busy computer needs more than the 5 s default
    hookTimeout: 60000,
    reporters: [path.join(here, "reporter", "json-reporter.mjs")],
  },
});
