# playtest/: design notes (for Claude and Corey, not for the son; his guide is README.md)

`playtest/` is the son's playground for the Field Test (`deploy/tests/field`). He adds **players**, **measures**
and **areas** ("field trips") by dropping one file in a folder. Nothing in his game code changes. The Field Test
report stays exactly as it is today: `node playtest/playtest.mjs` is `node gauntlet.mjs field`, byte for byte.

## 0. Three rules that shape everything

1. **The host never imports a file from `playtest/`.** Players, measures and areas are his code, so they run only
   inside Vitest, and on this server Vitest runs only contained (Docker, `--network none`, read-only; forced by
   `gauntlet.local.json`). The host only reads file NAMES (`readdirSync`) and JSON the container wrote. On his
   Windows laptop the same Vitest runs directly, so both machines use one code path.
2. **One broken file never stops the others.** Every plug-in is loaded on its own inside `try/catch`; a failure
   becomes one line `BROKEN: players/foo.ts - <plain reason>` and the run goes on without it.
3. **The default area is today's Field Test.** Its players, skills, seeds and budgets stay pinned in our code
   (`field/jobs.mjs`, `BUDGETS` in `field/campaign.ts`), not in a file he can change by accident. `out/field.txt`
   and `out/field.json` are written only by the existing code path, unchanged.

## 1. Folder

```
playtest/
  README.md            his guide: what, how to run, how to add each kind, one tiny worked example each
  DESIGN-NOTES.md      this file
  playtest.mjs         the front door (plain Node, no dependencies, path.join only)
  players/*.ts         one per player type. Moved from field/personas.ts: rusher careful collector grinder masher
  measures/*.mjs       one per measure. Shipped: m1-danger m2-feel m3-floor-time m4-level-ups m5-rewards
                       m6-empty-deaths m7-progress m8-power (mirrors of the core M1..M8, see 3.3)
  areas/*.ts           field trips. Shipped: whole-game (= today), first-10-minutes, boss-50, floor-70-swarm, deep-gear
  _templates/          new-player.ts, new-measure.mjs, new-area.ts: copy-me files, a comment on every line
  reports/             output, git-ignored (playtest/.gitignore: `reports/*`, `!reports/.gitkeep`)
```

Discovery, the same for all three folders: every file in the folder whose name matches `^[a-z][a-z0-9-]{0,23}\.(ts|mjs)$`
(players and areas `.ts`, measures `.mjs`), sorted by name with a plain `<` compare (same order on Windows and Linux).
Skipped without a message: names starting with `_` or `.`, `*.test.*`, sub-folders. A file with any other name
(capitals, spaces, wrong extension) is reported `BROKEN: players/My Bot.ts - file names use only a-z, 0-9 and -`.
The plug-in's **name is its file name** (no `.ts`/`.mjs`); an exported `name` that differs is BROKEN.

## 2. How the container sees `playtest/`

- `runner/launch.mjs`: `job.playtestDir` (default `REPO_ROOT/playtest`). Contained: one more mount
  `-v <playtestDir>:/w/playtest:ro` and `-e PLAYTEST_DIR=/w/playtest`. Direct (his laptop): env
  `PLAYTEST_DIR=<playtestDir>`. Every other command passes it too; nothing else reads it, so their output is unchanged.
- `vitest.config.mjs`: two more aliases. `@field` -> `deploy/tests/field` (in the container `/w/tests/field`) and
  `@playtest` -> `PLAYTEST_DIR`. `server.fs.strict` is already false, so files outside the root load.
  His files import ONLY `@field/kit` (types + helpers) and `@game/...` (read-only game). No npm packages, no `node:` imports
  in players and areas (a measure may not import anything except `@field/kit`). Breaking that is not blocked by a
  checker; it just fails to load in the container (no network, read-only), which shows as BROKEN.
- New `field/kit.ts`: the one module his files import. Re-exports from `bots/bots.ts` (`BOTS`, `careful`, `nearest`,
  `walk`, `tap`, `norm`, `newMem`), `lib/drive.ts` (`IDLE`, `Input`), the town helpers moved out of `personas.ts`
  (`equipBest`, `upgradeAllInto`, `spreadGold`, `sellCommons`, `powerOf`, `lowHp`, `lowestUpgradeCost`), the engine
  namespaces `E` and `chest`, the measure helpers from `metrics.mjs` (`attemptsOf`, `median`, `SRC`, `T`) and `coreFor`
  (3.3). Plus the types `Player`, `Measure`, `Area`, `TownAction`.
- New `field/plugins.ts`: the loader. `loadAll(dir) -> { players, measures, areas, broken: [{file, reason}] }`,
  using `fs.readdirSync` + `await import(path)` per file (Vitest transforms `.ts`), each in its own `try/catch`,
  then `validate*` (section 3). The lanes call it once at start. `personas.ts` keeps `SkillHands`, `SKILL_MODEL`,
  `skillNoise`; `PERSONA_DEFS` is removed (bots and feel never imported it; only `campaign.ts` and `lane.ts` did).
  `runCampaign(persona, skill, seed, opts)` gets `opts.player` (the loaded definition) and `opts.area`.

## 3. Plug-in contract

All three are `export default { ... }` objects. Anything not listed is ignored. Validation runs once at load.

### 3.1 Player (`players/<name>.ts`)

```ts
export interface Player {
  name: string;            // = file name
  about: string;           // one plain line, shown by `list` (required, 1-80 chars)
  builtOn: string;         // which bot from bots/bots.ts it starts from (info only)
  baseline?: boolean;      // true = a comparison player (like masher): left out of "all" and of the pooled numbers
  makeBot(): Bot;          // a fresh bot for one run: { name, input(run, mem) -> Input, onFloorClear }
  onFloorClear(run, startFloor: number, startDeepest: number): "descend" | "extract";
  town(state): { state; actions: TownAction[] };   // between runs; engine functions only (kit helpers)
}
```
The five shipped files are the current `PERSONA_DEFS` entries cut and pasted with their helpers' imports changed to
`@field/kit`. Same code, same order of random draws, so the default traces are the same bytes.
BROKEN reasons: file does not load (first line of the error, e.g. "a typo stops the file loading: Unexpected token
(line 12)"); no default export; name differs from file name; `makeBot`/`onFloorClear`/`town` missing or not a function;
`about` missing. A player that throws DURING a campaign is the existing per-campaign BROKEN line
(`BROKEN rusher-good-2000: ...`); the other campaigns go on.

### 3.2 Area (`areas/<name>.ts`, a "field trip")

```ts
export interface Area {
  name: string; about: string;              // = file name; one plain line
  core?: true;                              // ONLY whole-game.ts: "run today's Field Test"; every other field is ignored
  players?: string[] | "all";               // default "all" = every non-baseline player found, in name order
  baseline?: string | null;                 // default null (whole-game uses masher via core)
  skills?: ("new" | "good")[];              // default ["good"]
  seeds?: number;                           // 1-5, default 2.   seed?: first seed, default 2000
  start?: {                                 // the starting save; leave out = a fresh save (as today)
    floor?: 1 | 11 | 21 | 31 | 41 | 51 | 61 | 71 | 81 | 91;   // a signal-link floor; all links up to it are unlocked
    level?: number;                         // 1-100
    gold?: number;                          // 0-10,000,000
    upgrades?: Partial<Record<Slot, number>>;   // slot upgrade levels, 1-100
    gear?: "none" | "found-on-start-floor"; // "found-...": E.makeGear(floor, slot) once per slot, then EQUIP BEST
  };
  stopAt?: { floor: number };               // end the campaign once this floor is cleared (end reason "goal")
  budget?: { maxRuns: number; maxGameMinutes: number };   // full mode; caps 300 runs, 300 game-minutes
  quick?: { seeds?: number; maxRuns?: number; maxGameMinutes?: number };   // what --quick uses
  measures?: string[] | "all";              // HIS measures to show after the report; default "all"
}
```
- Plan: jobs = seeds x players x skills (+ baseline/good), same ordering rule as `fieldJobs` (good first). At most 60
  campaigns, and players x budget must fit the lane timeout (15 wall-clock minutes per lane): validation rejects
  `seeds x players x skills > 60` with a plain reason. floorFrameCap and plateauRuns stay core (not settable).
- `start` is applied by `campaign.ts` right after `useSeed(seed)` to the fresh profile, using engine functions
  only (`makeGear`, `equipBestGearFromBank`); `deepestFloor = floor - 1`, `unlockedSignalLinks = [1, 11, ..., floor]`,
  `level` with `xp: 0` and the engine's xp-to-next for that level, `introWatched: true`.
- BROKEN reasons (the area does not run; others still list): unknown player name ("players/foo.ts is missing");
  `start.floor` not a link floor; a number outside its range; too many campaigns; `core` on any file but whole-game.
- Trips write traces as `signal-field-trace/1.1` = `/1` plus `meta.area`, `meta.start`, and end reason `"goal"`
  (added to `trace-format.md`). The default area still writes `/1`. `metrics.mjs` reads both unchanged.

### 3.3 Measure (`measures/<name>.mjs`)

```js
export default {
  name: "boss-tries",                 // = file name
  title: "Tries per boss",            // short label for the report (1-40 chars)
  why: "de Mesentier Silva et al., AAAI",   // REQUIRED research source or "my own idea" (honesty rule 7)
  core: "M1",                         // ONLY on the 8 shipped mirrors; see below
  compute(traces, ctx) { return value },      // pure: the traces of ONE player/skill group; ctx = { group, area, T }
  warn(value, ctx) { return null | "plain sentence" | ["...", ...] },   // the warn rule
  show(value, ctx) { return "one line, at most 60 chars" },             // optional; default JSON.stringify, cut
};
```
- Pure means: no `fs`, no `Date`, no `Math.random`, no game import; same traces in, same value out. Not enforced
  by a sandbox; the contract check (below) catches a measure that gives different answers twice.
- **The 8 mirrors** (`core: "M1".."M8"`) have `compute = (traces, ctx) => coreFor(traces).groups[ctx.group].M1`
  (`coreFor` = `computeMetrics` cached per traces array) and `warn` = the core warnings with that id. They exist so
  he can read what each measure does, see its source, and copy one. They are **not** used to build the main report:
  the report keeps calling `computeMetrics` in `metrics.mjs`, which is why it stays byte-identical. Editing a
  mirror changes nothing in the report; README and the mirror's top comment say so: "to change a rule, copy me to a
  new name". A new check `field/playtest-contract.test.ts` (runs with `field`, counted in "own checks") asserts each
  mirror's compute equals the core numbers on the two fixtures, and that every non-core measure returns the same
  value twice.
- Measures run inside the container in a short **second Vitest pass** (`field/measure-pass.test.ts`, 2g memory),
  only when the run has at least one non-core measure to show. It reads `out/field/trace-*.json`, calls each
  measure per group in `try/catch`, and writes `out/field/playtest.json`. A measure that throws or returns
  `undefined`/a function: `BROKEN: measures/foo.mjs - compute stopped: <first line>`; the others still show.
  With only the shipped files there is no second pass, so the default run takes the same time as today.

## 4. Front door -> `gauntlet.mjs field`

`playtest.mjs` spawns `process.execPath deploy/tests/gauntlet.mjs field ...` (path.join from its own folder,
`stdio: "inherit"`, passes the exit code back). It never imports Vitest or his files. Extra flags pass through
(`--seeds --seed --persona --skill --no-color --ref --src`).

| playtest.mjs            | runs                                                      | notes |
|-------------------------|-----------------------------------------------------------|-------|
| (nothing)               | `field`                                                   | today's full report, unchanged |
| `quick`                 | `field --quick`                                           | |
| `run <area> [--quick]`  | `field --trip <area>` (`whole-game` -> plain `field`)     | new gauntlet flag `--trip NAME`; host checks only that `areas/NAME.ts` exists |
| `list`                  | `field --list`                                            | container loads every plug-in (`field/plugins.test.ts`), writes `out/field/plugins.json`; host prints players / measures / areas with `about`, then BROKEN lines |
| `new player|measure|area <name>` | host only: copies `_templates/new-*.{ts,mjs}`, replaces `NAME_HERE` | refuses a bad or taken name; prints the path to edit and the next command to try. No code runs |
| `compare [ref] [--full]`| `field --ref <ref, default main> [--quick]`, then `field [--quick]` | quick unless `--full`; prints the BIG PICTURE and PLAYERS lines of both side by side; both reports saved |
| `help`                  | prints README's command table                             | |

Inside `gauntlet.mjs field`: `--trip` and `--list` are accepted only with `field`; `--persona` is checked against
the file names in `playtest/players/` (readdir) instead of the fixed list. Job env gains `FIELD_TRIP=<name>`.
Without `--trip`, lanes use `fieldJobs` exactly as now. With `--trip`, lanes build the plan from the area, and the
lane that wins `mkdir claims/plan` writes `out/field/plan.json` (`{jobs, broken}`); the host reads it after the run
to collect traces and count `expected` (the host cannot read a `.ts` area). Every run's lanes also write
`out/field/plugins.json` (same claim trick) so BROKEN plug-ins show even in the default run.

Output: after the existing report and the `(N s. Written ...)` line, the host prints a `PLAYTEST` block only when
there is something to say: `BROKEN: ...` lines (all plug-ins, used or not) and, for trips or his own measures,
`YOUR MEASURES (hints)` with one line per measure per group plus its warnings and `why`. Every run also copies the
report to `playtest/reports/<area>-<source label>.txt` (+ `.json` = field.json plus playtest.json), overwriting
the previous one of the same name. For a trip, line 0 becomes `The Gauntlet - FIELD TRIP <area> on ...`
(only change to a trip's core report text); `out/field.txt/json` hold the last run of any area, as today.

## 5. Keeping today's report byte-identical

- Default run = no `FIELD_TRIP`: `fieldJobs`, `BUDGETS`, `renderReport`, `writeFieldFiles`, the title line and the
  pre-run console line are untouched. The only moved code is the five players (cut-paste) and the town helpers
  (moved into `kit.ts`); same functions, same call order, so the random streams match.
- The PLAYTEST block and `playtest/reports/` are written outside `out/field.*`, never into them.
- Own checks: `runner/field.mjs` counts only `metrics.test.ts` in "Field Test's own checks: 15 of 15 ok" (as now),
  and its `laneBroken` filter must also skip `playtest-contract.test.ts`, or a failing contract check would show
  as a BROKEN campaign. The contract check's result prints in the PLAYTEST block (`Playtest checks: N of M ok`).
  So field.txt has no expected difference at all. Proof before commit: `field --quick` on `main` and on the branch,
  then `diff` of `out/field.json` and `out/field.txt` (both must be identical), and `test`, `feel`, `all`,
  `selftest` print the same as on `main`.
- `package.json` (his) gets three script lines, written like the gauntlet ones and nothing else, lockfile untouched:
  `"playtest": "node ../../playtest/playtest.mjs"`, `"playtest:quick": "node ../../playtest/playtest.mjs quick"`,
  `"playtest:list": "node ../../playtest/playtest.mjs list"`.

## 6. Not done here (said plainly)

No sandbox inside Vitest beyond the container: on his laptop his files run with his own rights, like his game.
Purity of measures is checked by "same value twice", not proven. Bots still cannot feel fun; every new measure
needs a `why`, and the README tells him "my own idea" is a fine answer but must be written.

## 7. As built (2026-12-25): where the build differs from the notes above

- `ctx` given to a measure is `{ group, area, T, traces }` (`traces` added: the mirrors' `warn` needs the group's traces).
- The PLAYTEST block prints only when there is something to say (a BROKEN line, his own measures, a failed contract
  check) or on a field trip; otherwise the console output is the same as before. The block always goes into
  `playtest/reports/<area>-<mode>-<label>.txt` (+ `.json`), mode = quick/full, label = `here` or the ref's short sha.
- `start.upgrades` also takes `{ all: N }` (every slot), slot names win over `all`; other keys are BROKEN.
- Trip defaults: seeds 2, skills ["good"], seed 2000, budget 60 runs / 90 game-min; `--quick` = good skill only,
  no baseline, quick.seeds (1), and at most 20 runs / 30 game-min unless the area's `quick` says otherwise.
- `--trip` cannot be combined with `--skill` (the area file picks it). `--trip X --persona P` sends only player P on that trip (2026-12-25, after the kid test).
- A player the default run needs (rusher, careful, collector, grinder, masher) that is missing or BROKEN makes its
  campaigns BROKEN in the report (the usual per-campaign line), the rest still run.

## After the first kid test (2026-12-25)

What confused him, and what changed (the Field Test report and its numbers are unchanged; quick, full and the
boss-50 quick trip were compared byte for byte, traces included):
- Bot names: README and template list the two fighting styles (`BOTS.careful`, `BOTS.masher`); a wrong name is
  BROKEN at `list` (the loader calls `makeBot()` once) with the names to use. `new player X --from collector`
  copies a player that grabs loot and chests.
- Wrong run fields: the loader dry-runs `onFloorClear` and the bot once on a fresh floor-1 run and prints a
  CHECK line for every field read that a run does not have (`run.hp` -> "health is run.player.health ...").
  Kit helper `healthPercent(run)`. CHECK lines never stop a player from playing.
- Does it behave? `playtest.mjs try <player>`: a quick game with only that player, then a diary from its trace
  (every floor cleared, health, descend/extract).
- Boss trips: table "floor-N boss = start N-9, stopAt N"; the start.floor error suggests the right floor.
- `maxRuns` is per campaign (one player, one seed); `gear: "none"` = the starter Common gear.
- A measure that gives `null` shows "no data: nothing to count in these runs" (warn is skipped); NaN is named.
- Events are not linked (chest vs loot): said in README and the measure template.
- Which report is mine: README; the Saved line says "your copy".
