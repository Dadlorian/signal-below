// `node playtest/playtest.mjs list` (= gauntlet.mjs field --list): loads every file in playtest/ (inside the container
// on the server) and writes out/field/plugins.json for the host to print. A broken file is data here, not a failure.
import { test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadAll, summary } from "./plugins";

test("playtest folder: load every player, measure and area", async () => {
  const out = path.join(process.env.GAUNTLET_OUT || path.join(process.cwd(), "out"), "field");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "plugins.json"), JSON.stringify(summary(await loadAll()), null, 1) + "\n");
});
