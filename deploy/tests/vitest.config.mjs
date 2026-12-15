// The Gauntlet's Vitest settings. Our file, not his. Run through gauntlet-container.sh on the server.
import { defineConfig } from "vitest/config";

const GAME_SRC = process.env.GAME_SRC || "../../project-bolt-stackblitz-starters-kppnjtxg/project/src";

export default defineConfig({
  cacheDir: process.env.VITE_CACHE_DIR || "/tmp/gauntlet-vite-cache",
  resolve: { alias: { "@game": GAME_SRC } },
  server: { fs: { strict: false } },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**"],
    setupFiles: ["./lib/setup.ts"],
    passWithNoTests: false,
  },
});
