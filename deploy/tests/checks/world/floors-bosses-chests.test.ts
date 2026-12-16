// AREA world: floors, bosses and chests. Rules only: no snapshots, no copied formulas.
import { expect } from "vitest";
import { check } from "../../lib/check";

const IDLE = { moveX: 0, moveY: 0, lookX: 1, lookY: 0, attack: false, guard: false, dodge: false, interact: false };
const rankOf = (r: string) => ["Common", "Uncommon", "Rare", "Epic", "Legendary"].indexOf(r);

check({
  name: "Going down adds exactly one floor",
  area: "world",
  ifBroken: "DESCEND could skip a floor or repeat one, so floors (and boss floors) would come at the wrong time.",
  needs: ["descendToNextFloor"],
  run: ({ E, drive, useSeed, problems }) => {
    for (let f = 1; f <= 100; f++) {
      useSeed(1000 + f);
      const run = E.createDeepSignalRun(drive.profileWithFloors(100), f, "playing");
      const out = drive.atFloorClear(run, "descend");
      expect(out.roomIndex, `floor ${f}: roomIndex`).toBe(run.roomIndex + 1);
      expect(out.profile.lastBattledFloor, `floor ${f}: last battled floor`).toBe(f + 1);
      expect(out.pickups, `floor ${f}: loot left lying`).toEqual([]);
      expect(problems(out), `floor ${f}: broken numbers after descend`).toEqual([]);
    }
  },
});

check({
  name: "Every 10th floor is a boss floor, and floor 100 is the final one",
  area: "world",
  ifBroken: "A guardian could be missing on its floor, or appear on a normal floor, or the ending would not trigger.",
  needs: ["createDeepSignalRun", "startDeepSignalRun"],
  run: ({ E, drive, useSeed }) => {
    const bossFloors: number[] = [];
    for (let f = 1; f <= 100; f++) {
      useSeed(2000 + f);
      const run = E.createDeepSignalRun(drive.profileWithFloors(100), f, "playing");
      const room = run.currentRoom;
      const bosses = run.enemies.filter((e: any) => e.kind === "boss");
      if (room.isBossFloor) bossFloors.push(f);
      expect(room.isBossFloor, `floor ${f} boss flag`).toBe(f % 10 === 0);
      expect(room.isFinalBoss, `floor ${f} final flag`).toBe(f === 100);
      expect(bosses.length, `floor ${f} boss count`).toBe(room.isBossFloor ? 1 : 0);
      if (room.isBossFloor) expect(room.bossSpec?.floor, `floor ${f} boss spec`).toBe(f);
      // starting on it from the menu shows the boss intro
      const started = E.startDeepSignalRun(run, f);
      expect(started.status, `floor ${f} start status`).toBe(f % 10 === 0 ? "boss-intro" : "playing");
    }
    expect(bossFloors).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  },
});

check({
  name: "Bosses get tougher the deeper they are",
  area: "world",
  ifBroken: "A deeper guardian could be easier than an earlier one, or have no health at all.",
  needs: ["getBossMaxHpForFloor"],
  run: ({ E, drive, useSeed }) => {
    let prevTable = 0;
    let prevInRun = 0;
    for (let f = 10; f <= 100; f += 10) {
      const hp = E.getBossMaxHpForFloor(f);
      expect(Number.isFinite(hp) && hp > 0, `floor ${f} boss HP is a real positive number`).toBe(true);
      expect(hp, `floor ${f} boss HP is above the floor before`).toBeGreaterThan(prevTable);
      prevTable = hp;
      useSeed(3000 + f);
      const boss = E.createDeepSignalRun(drive.profileWithFloors(100), f, "playing").enemies.find((e: any) => e.kind === "boss");
      expect(boss, `floor ${f} has a boss in the room`).toBeTruthy();
      expect(boss.maxHealth, `floor ${f} room boss HP is above the floor before`).toBeGreaterThan(prevInRun);
      expect(boss.health, `floor ${f} boss starts at full health`).toBe(boss.maxHealth);
      prevInRun = boss.maxHealth;
    }
  },
});

check({
  name: "A chest opens only when you are close and E was just pressed, and gives Rare or better",
  area: "world",
  ifBroken: "Chests could open from across the room or by holding E, or hand out Common junk.",
  needs: ["tryOpenChest", "makeGear"],
  run: ({ E, chest }) => {
    const mk = (rarity: string) => ({ x: 300, y: 200, opened: false, rarity }) as any;
    const drops = () => { const list: any[] = []; return { list, spawn: (p: any[], _x: number, _y: number, payload: any) => { p.push(payload); } }; };
    const near = { x: 310, y: 200 };
    const far = { x: 600, y: 60 };
    const tryIt = (c: any, player: any, pressed: boolean) => {
      const d = drops();
      const out = chest.tryOpenChest(c, player, pressed, 20, d.list, E.makeGear, d.spawn as any);
      return { out, list: d.list };
    };
    // not pressed: nothing
    let r = tryIt(mk("Rare"), near, false);
    expect(r.out.opened, "near, E not pressed").toBe(false);
    expect(r.list.length).toBe(0);
    // pressed but far: nothing
    r = tryIt(mk("Rare"), far, true);
    expect(r.out.opened, "far away, E pressed").toBe(false);
    expect(r.list.length).toBe(0);
    // near + pressed: opens and gives loot; the gear is at least Rare
    for (const rar of ["Rare", "Epic", "Legendary"]) {
      for (let i = 0; i < 20; i++) {
        r = tryIt(mk(rar), near, true);
        expect(r.out.opened, `near + E (${rar} chest)`).toBe(true);
        const gear = r.list.filter((p) => p.item);
        expect(gear.length, "one gear piece").toBe(1);
        expect(rankOf(gear[0].item.rarity), `gear from a ${rar} chest is Rare or better`).toBeGreaterThanOrEqual(rankOf("Rare"));
      }
    }
    // an opened chest does not pay out twice
    const again = tryIt({ ...mk("Rare"), opened: true }, near, true);
    expect(again.list.length, "already opened").toBe(0);
  },
});

check({
  name: "Chests the game builds are Rare or better, and open in real play only on a fresh E press",
  area: "world",
  ifBroken: "Floors could spawn weak chests, or a chest could open while you hold E from the last room.",
  needs: ["createDeepSignalRun", "stepDeepSignalRun"],
  run: ({ E, drive, useSeed }) => {
    let chests = 0;
    for (let f = 1; f <= 100; f++) {
      for (let s = 0; s < 8; s++) {
        useSeed(f * 100 + s);
        const run = E.createDeepSignalRun(drive.profileWithFloors(100), f, "playing");
        const c = run.currentRoom.rareChest;
        if (!c) continue;
        chests++;
        expect(rankOf(c.rarity), `floor ${f} chest rarity ${c.rarity}`).toBeGreaterThanOrEqual(rankOf("Rare"));
      }
    }
    expect(chests, "sampling found some chests").toBeGreaterThan(20);
    // real play: stand on a chest, no enemies
    const setup = (interactWasDown: boolean) => {
      useSeed(4242);
      const base = E.createDeepSignalRun(drive.profileWithFloors(100), 5, "playing");
      const chest = { x: 400, y: 200, opened: false, rarity: "Epic", isMimic: false };
      return { ...base, enemies: [], interactWasDown, currentRoom: { ...base.currentRoom, rareChest: chest }, player: { ...base.player, x: 400, y: 200 } };
    };
    const held = E.stepDeepSignalRun(setup(true), { ...IDLE, interact: true }, 16);
    expect(held.currentRoom.rareChest?.opened, "E was already held").toBe(false);
    const idle = E.stepDeepSignalRun(setup(false), IDLE, 16);
    expect(idle.currentRoom.rareChest?.opened, "E not pressed").toBe(false);
    const pressed = E.stepDeepSignalRun(setup(false), { ...IDLE, interact: true }, 16);
    expect(pressed.currentRoom.rareChest?.opened, "E freshly pressed").toBe(true);
    // the loot lands on the floor, or goes straight into the pack if the hero stands on it
    expect(pressed.pickups.length + pressed.carriedGear.length + pressed.carriedGold + pressed.carriedDiamonds, "chest paid out something").toBeGreaterThan(0);
  },
});

check({
  name: "Buying a diamond-shop offer without enough diamonds changes nothing (and with enough, costs exactly the price)",
  area: "world",
  ifBroken: "Players could get shop items for free or lose diamonds without getting the item.",
  needs: ["openDiamondMerchant", "buyDiamondShopOffer"],
  run: ({ E, drive, useSeed, problems }) => {
    useSeed(5150);
    const base = E.createDeepSignalRun(drive.profileWithFloors(10), 5, "playing");
    const poor = E.openDiamondMerchant({ ...base, status: "floor-clear", carriedDiamonds: 0, profile: { ...base.profile, diamonds: 0 } });
    expect(poor.status).toBe("shop");
    expect(poor.shopOffers.length).toBeGreaterThan(0);
    for (const o of poor.shopOffers) {
      const out = E.buyDiamondShopOffer(poor, o.id);
      expect(out, `${o.id}: no diamonds, nothing changes`).toEqual(poor);
    }
    // one diamond short of the price: still nothing
    for (const o of poor.shopOffers) {
      const short = { ...poor, carriedDiamonds: Math.max(0, o.diamondCost - 2), profile: { ...poor.profile, diamonds: 1 } };
      expect(short.carriedDiamonds + short.profile.diamonds, "setup is short").toBeLessThan(o.diamondCost);
      expect(E.buyDiamondShopOffer(short, o.id), `${o.id}: one short, nothing changes`).toEqual(short);
    }
    // enough: pays exactly the price and marks it bought
    for (const o of poor.shopOffers) {
      const rich = { ...poor, carriedDiamonds: 3, profile: { ...poor.profile, diamonds: o.diamondCost + 5 } };
      const before = rich.carriedDiamonds + rich.profile.diamonds;
      const out = E.buyDiamondShopOffer(rich, o.id);
      expect(before - (out.carriedDiamonds + out.profile.diamonds), `${o.id}: price paid`).toBe(o.diamondCost);
      expect(out.shopOffers.find((x: any) => x.id === o.id)?.purchased, `${o.id}: marked bought`).toBe(true);
      expect(problems(out), `${o.id}: numbers stay valid`).toEqual([]);
      // buying the same thing again does nothing
      expect(E.buyDiamondShopOffer(out, o.id), `${o.id}: second buy`).toEqual(out);
    }
  },
});

check({
  name: "DESCEND keeps a quarter of the loot left on the floor",
  area: "world",
  ifBroken: "Players would keep all of the floor's loot (or none of it) when they go deeper.",
  needs: ["descendToNextFloor", "keepSomeLoot"],
  run: ({ E, drive, useSeed }) => {
    const item = (id: string) => ({ id, baseKey: `weapon:Common:${id}`, name: id, rarity: "Common", slot: "weapon", count: 1, power: 1, attackBonus: 1, healthBonus: 0, guardBonus: 0, agilityBonus: 0, ascensionRank: 0 });
    const pk = (extra: any) => ({ id: 1, x: 100, y: 100, z: 0, vx: 0, vy: 0, vz: 0, ...extra });
    useSeed(9090);
    const base = E.createDeepSignalRun(drive.profileWithFloors(10), 3, "playing");
    const withLoot = (pickups: any[]) => ({ ...base, status: "floor-clear" as const, carriedGold: 50, carriedDiamonds: 7, carriedGear: [], pickups });

    // 100 gold and 8 gems lying on the floor: a quarter is kept on top of what you carry
    let out = E.descendToNextFloor(withLoot([pk({ goldAmount: 100 }), pk({ diamondAmount: 8 })]));
    expect(out.carriedGold, "gold 50 + 25% of 100").toBe(75);
    expect(out.carriedDiamonds, "gems 7 + 25% of 8").toBe(9);
    // bigger pile, same share
    out = E.descendToNextFloor(withLoot([pk({ goldAmount: 400 })]));
    expect(out.carriedGold).toBe(150);
    // a tiny pile still gives at least 1 (but never more than was there)
    out = E.descendToNextFloor(withLoot([pk({ goldAmount: 1 }), pk({ diamondAmount: 1 })]));
    expect(out.carriedGold).toBe(51);
    expect(out.carriedDiamonds).toBe(8);
    // nothing lying around: nothing added
    out = E.descendToNextFloor(withLoot([]));
    expect(out.carriedGold).toBe(50);
    expect(out.carriedDiamonds).toBe(7);
    // gear: each piece is kept or left, never duplicated or invented; about a quarter over many pieces
    const pile = Array.from({ length: 400 }, (_, i) => pk({ item: item(`x${i}`) }));
    out = E.descendToNextFloor(withLoot(pile));
    const keptIds = out.carriedGear.map((g: any) => g.id);
    expect(new Set(keptIds).size, "no gear duplicated").toBe(keptIds.length);
    for (const g of out.carriedGear) expect(pile.some((p: any) => p.item.id === g.id), "kept gear came from the floor").toBe(true);
    expect(keptIds.length, "about a quarter of 400 pieces").toBeGreaterThan(50);
    expect(keptIds.length, "about a quarter of 400 pieces").toBeLessThan(150);
    expect(out.pickups, "the floor is cleared").toEqual([]);
  },
});
