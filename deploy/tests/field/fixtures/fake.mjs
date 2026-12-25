// Hand-made fake campaigns for the Field Test unit checks (trace format signal-field-trace/1). No game, no engine, no randomness.
const snap = (o = {}) => ({ level: 1, xp: 0, gold: 0, diamonds: 0, deepest: 1, highestLink: 1, vaultStacks: 0, itemsFound: 0, enemiesSeen: 0,
  slots: { weapon: 1, helmet: 1, chestplate: 1, pants: 1, shoes: 1, necklace: 1, ring: 1 }, power: { attack: 10, maxHealth: 100, index: 1000 }, ...o });

/**
 * plan = array of runs: { to: floor reached, die: bool, secPerFloor, minHp: (floor)=>pct, extra: (floor, t)=>events[] , gold }
 * Each run starts at the deepest floor reached so far (like DEPLOY AGAIN).
 */
export function makeTrace({ persona = "careful", skill = "good", seed = 1, plan, levelUpEvery = null, endReason = "max-runs" }) {
  const events = [], runs = []; let t = 0, deepest = 1, level = 1, gold = 0, items = 0, lastLv = 0;
  plan.forEach((p, i) => {
    const start = snap({ level, gold, deepest, itemsFound: items, power: { attack: 10, maxHealth: 100, index: 1000 + 100 * (level - 1) } });
    const t0 = t, startFloor = p.from ?? deepest; events.push({ t, run: i + 1, floor: startFloor, type: "run-start", snap: start });
    let f = startFloor, outcome = "extracted";
    for (; f <= p.to; f++) {
      const sec = typeof p.sec === "function" ? p.sec(f) : (p.sec ?? 30), hp = typeof p.minHp === "function" ? p.minHp(f) : (p.minHp ?? 60);
      events.push({ t, run: i + 1, floor: f, type: "floor-start", boss: f % 10 === 0, sector: "s1", enemies: 5, challenge: { hpMed: 50, dmgMed: 10, bossHp: 0, hitsToKill: 3, hitsToDie: 8 } });
      for (const x of (p.extra ? p.extra(f, t) : [])) events.push({ run: i + 1, floor: f, t, ...x });
      if (hp < 15) events.push({ t, run: i + 1, floor: f, type: "near-death", hpPct: hp });
      t += sec * 1000;
      if (levelUpEvery && t - lastLv >= levelUpEvery(level)) { events.push({ t, run: i + 1, floor: f, type: "level-up", from: level, to: level + 1 }); level++; lastLv = t; }
      if (p.die && f === p.to) { events.push({ t, run: i + 1, floor: f, type: "death", seconds: sec, minHpPct: Math.min(hp, 5), keptGold: 0, killer: "grunt", boss: f % 10 === 0 }); outcome = "died"; break; }
      events.push({ t, run: i + 1, floor: f, type: "floor-clear", seconds: sec, hpPct: hp, minHpPct: hp, kills: 5 });
      if (f % 10 === 0) events.push({ t, run: i + 1, floor: f, type: "boss-win", name: `B${f}`, seconds: sec, hpPct: hp, tryNo: p.tryNo ?? 1 });
    }
    deepest = Math.max(deepest, outcome === "died" ? p.to - 1 : p.to);
    gold += p.gold ?? 0; if (p.item) items += p.item;
    const end = snap({ level, gold, deepest, itemsFound: items, power: { attack: 10, maxHealth: 100, index: 1000 + 100 * (level - 1) } });
    runs.push({ run: i + 1, startFloor, t0, t1: t, frames: Math.round((t - t0) / 16), outcome, lastFloor: Math.min(f, p.to), start, end, samples: [] });
  });
  return { format: "signal-field-trace/1", meta: { persona, skill, seed, mode: "quick", game: "fake", frameMs: 16, sampleEvery: 60, budget: {}, skillModel: {}, introSkipped: true }, runs, events: events.sort((a, b) => a.t - b.t), end: { reason: endReason, runs: runs.length, frames: Math.round(t / 16), t, final: runs.at(-1).end } };
}
