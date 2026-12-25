// Writes the two small fixture traces next to this file:  node fixtures/dump.mjs   (our own code only)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { makeTrace } from "./fake.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const easy = makeTrace({ persona: "careful", skill: "good", seed: 1, plan: Array.from({ length: 6 }, (_, i) => ({ to: 3 + i * 2, die: i % 3 === 2, sec: 20, minHp: 50, gold: 10, item: 1 })), levelUpEvery: () => 90000 });
const wall = makeTrace({ persona: "rusher", skill: "new", seed: 1, plan: Array.from({ length: 8 }, () => ({ to: 4, die: true, sec: 15, minHp: 10 })), endReason: "plateau" });
fs.writeFileSync(path.join(here, "trace-easy.json"), JSON.stringify(easy, null, 1));
fs.writeFileSync(path.join(here, "trace-wall.json"), JSON.stringify(wall, null, 1));
