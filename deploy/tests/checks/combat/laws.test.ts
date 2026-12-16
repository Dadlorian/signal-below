// AREA combat: engine laws 1, 2 and 3 for fighting: an enemy next to the hero and swinging, and the hero dying.
import { expect } from "vitest";
import { check } from "../../lib/check";
import { frozen, noEdit } from "../../lib/freeze";
import { repeatable } from "../../lib/repeat";

const script = (f: number) => ({ lookX: 1, lookY: 0, moveX: 0, moveY: f % 60 > 45 ? 1 : 0, attack: f % 12 < 4, guard: f % 50 > 44, dodge: f % 41 === 0, interact: false });

/** Floor `floor` in "playing", the enemy list replaced by `n` copies of one real enemy standing right next to the hero. */
function fightRun(E: any, drive: any, n: number, floor: number, swinging: boolean): any {
  const run: any = E.createDeepSignalRun(drive.profileWithFloors(100), floor, "playing");
  const enemy = run.enemies.find((e: any) => e.kind === "stalker") ?? run.enemies[0];
  const enemies = Array.from({ length: n }, (_, i) => ({ ...enemy, id: 9000 + i, x: run.player.x + 30, y: run.player.y + (i - (n - 1) / 2) * 12, ...(swinging ? { windupMs: 5, attackCooldownMs: 0 } : {}) }));
  return { ...run, enemies };
}

check({
  name: "Law 2: a fight (hero swinging, enemy swinging back) does not edit the run it was handed",
  area: "combat", law: 2,
  ifBroken: "Hits could change the old state in place, so damage, kills or loot would be counted from a half-changed state.",
  needs: ["stepDeepSignalRun"],
  run: ({ E, drive }) => {
    let run: any = frozen(fightRun(E, drive, 2, 3, true));
    for (let f = 0; f < 90; f++) {
      const input = frozen({ ...drive.IDLE, ...script(f) });
      run = frozen(noEdit("stepDeepSignalRun (fighting)", () => drive.frame(run, input)));
      if (run.enemies.length < 2) run = frozen({ ...fightRun(E, drive, 2, 3, true), profile: run.profile });
    }
  },
});

check({
  name: "Law 2: the hero dying does not edit the run it was handed",
  area: "combat", law: 2,
  ifBroken: "Dying could change the old state in place (pack, gold share) instead of making a new one.",
  needs: ["stepDeepSignalRun"],
  run: ({ E, drive }) => {
    let run: any = fightRun(E, drive, 1, 1, true);
    run = frozen({ ...run, player: { ...run.player, health: 1, invulnerableMs: 0 }, carriedGold: 257, carriedGear: [E.makeGear(1)], carriedDiamonds: 4 });
    const out = noEdit("stepDeepSignalRun (hero dies)", () => drive.frame(run, drive.IDLE));
    expect(out.status, "the hero should have died in this setup").toBe("defeated");
  },
});

check({
  name: "Law 1: after fights and a death the numbers are still sane",
  area: "combat", law: 1,
  ifBroken: "A fight could leave health out of range, negative gold or a not-a-number somewhere in the run.",
  needs: ["stepDeepSignalRun"],
  run: ({ E, drive, problems }) => {
    for (const floor of [1, 20, 60]) {
      let run: any = fightRun(E, drive, 3, floor, true);
      for (let f = 0; f < 200; f++) {
        run = drive.frame(run, script(f));
        const bad = problems(run);
        if (bad.length) expect(bad, `floor ${floor}, frame ${f}`).toEqual([]);
      }
      const dying = { ...fightRun(E, drive, 1, floor, true) };
      dying.player = { ...dying.player, health: 1, invulnerableMs: 0 }; dying.carriedGold = 99;
      expect(problems(drive.frame(dying, drive.IDLE))).toEqual([]);
    }
  },
});

check({
  name: "Law 3: the same seed gives the same fight (300 frames), a different seed does not",
  area: "combat", law: 3,
  ifBroken: "The same fight would play out differently each time, so a fight bug could never be replayed.",
  needs: ["stepDeepSignalRun"],
  run: async () => {
    await repeatable(({ E, drive }) => {
      let run: any = fightRun(E, drive, 3, 4, true);
      const trace: number[] = [];
      for (let f = 0; f < 300; f++) { run = drive.frame(run, script(f)); trace.push(run.player.health, run.kills, run.enemies.length); }
      return { run, trace };
    });
  },
});
