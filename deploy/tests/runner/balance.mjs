// Balance table: prints the numbers from the golden balance recording (golden/record.test.ts) in plain words. Plain Node, runs no game code.
import fs from "node:fs";
import path from "node:path";

const FLOORS = [1, 10, 30, 50, 70, 100];
const HERO_LEVELS = [1, 10, 30, 50, 100];
const pad = (s, n) => String(s).padEnd(n);
const num = (v) => (v === undefined || v === null ? "-" : String(v));

/** Turn the recorded rows (what -> value) into plain-word text. */
export function formatBalance(rec, sourcePretty) {
  const row = new Map(rec.rows.map((r) => [r.what, r.value]));
  const L = [];
  L.push(`BALANCE TABLE: ${sourcePretty}`, "Numbers as the game computes them (same scripted runs as the golden recording). Nothing here is changed or guessed.", "");

  L.push("THE HERO (level, no gear, no stat points)", `  ${pad("level", 8)}${pad("health", 9)}${pad("hit (attack)", 14)}`);
  for (const lv of HERO_LEVELS) {
    const h = row.get(`hero level ${lv}, no gear, no points`);
    if (h) L.push(`  ${pad(lv, 8)}${pad(h.maxHealth, 9)}${pad(h.totalAttack, 14)}`);
  }
  const typical = row.get("hero level 10, no gear, no points");
  if (typical) L.push(`  A typical hero (level 10) has ${typical.maxHealth} health and hits for ${typical.totalAttack}.`);

  const scale = (attack) => 1 + Math.max(0, (attack - 25) / 150);
  L.push("", "ENEMY POWER SCALE (enemies hit harder as the hero's attack grows: 1 + (attack - 25) / 150, never below 1)");
  for (const a of [26, 44, 69, 344]) L.push(`  hero attack ${pad(a, 5)} -> enemyPowerScale ${scale(a).toFixed(3)}`);

  L.push("", "PER FLOOR", `  ${pad("floor", 7)}${pad("enemy health", 27)}${pad("enemy hit", 27)}${pad("boss health", 13)}${pad("boss hit", 14)}`);
  const floorRows = [];
  for (const f of FLOORS) {
    const list = row.get(`floor ${f} enemies (kind hp damage speed)`) ?? [];
    const parsed = list.map((s) => { const [kind, hp, dmg] = s.split(" "); return { kind, hp: +hp, dmg: +dmg }; });
    const foes = parsed.filter((e) => e.kind !== "boss");
    const boss = parsed.find((e) => e.kind === "boss");
    const range = (k) => (foes.length ? [Math.min(...foes.map((e) => e[k])), Math.max(...foes.map((e) => e[k]))].filter((v, i, a) => a.indexOf(v) === i).join("-") : "none");
    const bossHp = row.get(`boss max HP floor ${f}`);
    const hit1 = row.get(`floor ${f} first hit on a level 1 hero (attack 26)`);
    const hit60 = row.get(`floor ${f} first hit on a level 60 dmg 40 hero (attack 344)`);
    floorRows.push({ f, hit1, hit60 });
    L.push(`  ${pad(f, 7)}${pad(range("hp"), 27)}${pad(range("dmg"), 27)}${pad(num(bossHp), 13)}${pad(boss ? (boss.dmg || "0 (specials)") : "-", 14)}`);
  }
  L.push("  (enemy health and hit are the lowest-highest among the ordinary enemies on that floor's recorded layout; hit is the base number before enemyPowerScale)");

  L.push("", "THE FIRST HIT THE HERO TAKES (after enemyPowerScale)", `  ${pad("floor", 7)}${pad("level 1 hero (attack 26)", 28)}${pad("strong hero (attack 344)", 28)}`);
  const hitText = (h) => (h && typeof h === "object" ? `${h.damage} damage` : num(h));
  for (const r of floorRows) L.push(`  ${pad(r.f, 7)}${pad(hitText(r.hit1), 28)}${pad(hitText(r.hit60), 28)}`);

  L.push("", "GOLD AND XP FOR ONE KILL (a level 1 hero)", `  ${pad("floor", 7)}${pad("killed", 10)}${pad("gold", 7)}${pad("xp", 6)}${pad("score", 8)}`);
  for (const f of FLOORS) {
    const key = [...row.keys()].find((k) => k.startsWith(`floor ${f} reward for killing a `));
    if (!key) continue;
    const v = row.get(key);
    L.push(`  ${pad(f, 7)}${pad(key.replace(/^floor \d+ reward for killing a /, "").replace(/ \(.*$/, ""), 10)}${pad(v.gold, 7)}${pad(v.xp, 6)}${pad(v.score, 8)}`);
  }

  L.push("", "HEALING");
  L.push(`  spending a stat point (health or damage) heals ${num(row.get("heal from spending a stat point (health points)"))} health`);
  const stim = row.get("heal from the Nanite Repair Stim (to max)");
  if (stim) L.push(`  the Nanite Repair Stim heals to full (${stim.health} of ${stim.max}), leaving ${stim.gemsLeft} gems`);

  L.push("", "GOLD AND BANKING");
  const ext = row.get("EXTRACT with 100 gold and 3 gems carried (bank gold and gems after)");
  const dsc = row.get("DESCEND with 100 gold and 4 gems carried (carried after)");
  if (ext) L.push(`  EXTRACT with 100 gold and 3 gems carried: bank gets ${ext.gold} gold and ${ext.gems} gems`);
  if (dsc) L.push(`  DESCEND with 100 gold and 4 gems carried: carried afterwards ${dsc.gold} gold and ${dsc.gems} gems`);
  const up = [1, 5, 10, 50].map((n) => `level ${n}: ${num(row.get(`slot upgrade cost level ${n}`))}`);
  L.push(`  slot upgrade cost: ${up.join(", ")}`);
  const offers = row.get("diamond shop offers on floor 3 (label cost)");
  if (offers) L.push(`  diamond shop on floor 3: ${offers.join("; ")}`);

  L.push("", "BOSS HEALTH BEYOND FLOOR 100");
  for (const f of [110, 150]) L.push(`  floor ${f} (overdrive): ${num(row.get(`boss max HP floor ${f} (overdrive)`))}`);
  L.push("", "What this table does NOT cover: floors between the listed ones, boss attacks beyond their listed hit, gear drops and rarity rolls.");
  return L.join("\n") + "\n";
}

export function writeBalance(runDir, outDir, sourcePretty) {
  const f = path.join(runDir, "golden", "balance.json");
  if (!fs.existsSync(f)) return { error: "the balance run wrote no balance.json" };
  const text = formatBalance(JSON.parse(fs.readFileSync(f, "utf8")), sourcePretty);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "balance.txt"), text);
  return { text };
}
