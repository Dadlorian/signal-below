// Rules that must hold for ANY run at ANY moment. problems(run) returns plain sentences; empty list = nothing wrong found.
import * as S from "@game/lib/deep-signal-store";

export function problems(run: any): string[] {
  const out: string[] = [];
  const add = (s: string) => { if (out.length < 20) out.push(s); };

  // every number is a real number (checked everywhere inside the run)
  const seen = new Set<unknown>();
  const walk = (o: unknown, path: string, depth: number) => {
    if (typeof o === "number") { if (!Number.isFinite(o)) add(`${path} is not a real number (${o})`); return; }
    if (!o || typeof o !== "object" || depth > 8 || seen.has(o)) return;
    seen.add(o);
    for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`, depth + 1);
  };
  walk(run, "run", 0);

  const p = run?.player;
  if (p) {
    if (!(p.health >= 0 && p.health <= p.maxHealth)) add(`health ${p.health} is outside 0..${p.maxHealth}`);
    if (!(p.stamina >= 0 && p.stamina <= p.maxStamina)) add(`stamina ${p.stamina} is outside 0..${p.maxStamina}`);
    if (!(p.level >= 1)) add(`level ${p.level} is below 1`);
    if (!(p.xp < p.xpToNext)) add(`xp ${p.xp} is not below xpToNext ${p.xpToNext}`);
  }
  if (run?.carriedGold < 0) add(`carriedGold is below 0 (${run.carriedGold})`);
  if (run?.carriedDiamonds < 0) add(`carriedDiamonds is below 0 (${run.carriedDiamonds})`);

  const prof = run?.profile;
  if (prof) {
    if (prof.gold < 0) add(`profile gold is below 0 (${prof.gold})`);
    if (prof.diamonds < 0) add(`profile diamonds is below 0 (${prof.diamonds})`);
    if (!(prof.level >= 1)) add(`profile level ${prof.level} is below 1`);
    const max = (S as any).MAX_INVENTORY_SLOTS;
    if (Array.isArray(prof.bankedGear)) {
      if (typeof max === "number" && prof.bankedGear.length > max) add(`vault holds ${prof.bankedGear.length} stacks, limit is ${max}`);
      for (const g of prof.bankedGear) if (!(g.count >= 1 && g.count <= 9999)) add(`stack ${g.baseKey} has count ${g.count}`);
    }
    for (const [slot, lv] of Object.entries(prof.slotUpgradeLevels ?? {})) {
      if (!((lv as number) >= 1 && (lv as number) <= 250)) add(`slot ${slot} level ${lv} is outside 1..250`);
    }
  }
  if (Array.isArray(run?.carriedGear)) for (const g of run.carriedGear) if (!(g.count >= 1 && g.count <= 9999)) add(`carried ${g.baseKey} has count ${g.count}`);

  const ids = new Set<number>();
  for (const e of run?.enemies ?? []) {
    if (e.health > e.maxHealth) add(`enemy ${e.id} (${e.kind}) health ${e.health} is above max ${e.maxHealth}`);
    if (ids.has(e.id)) add(`two enemies share id ${e.id}`);
    ids.add(e.id);
  }
  return out;
}
