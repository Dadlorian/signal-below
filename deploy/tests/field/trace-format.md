# Field Test trace format `signal-field-trace/1`

This is the contract between builder A (`campaign.ts` writes it) and builder B (`metrics.mjs` reads it).
One campaign gives one JSON file: `out/field/trace-<persona>-<skill>-<seed>.json`. Neither side may add,
rename or drop a field without changing the version string.

Conventions:
- Time `t` = **campaign game-ms**, which is 16 x the frames played since the campaign began. Cutscene frames count. The town phase takes 0 ms.
- `floor` is 1-based (`roomIndex + 1`). `run` is 1-based.
- Percentages are whole numbers 0-100. Gold, gems and other counts are integers.
- Everything is deterministic. No wall-clock times, no object ids taken from `Math.random`.

```jsonc
{
  "format": "signal-field-trace/1",
  "meta": {
    "persona": "rusher|careful|collector|grinder|masher",
    "skill": "new|good",
    "seed": 2000,
    "mode": "quick|full",
    "game": "here | <ref label>",
    "frameMs": 16,
    "sampleEvery": 60,                    // frames between samples (~0.96 s)
    "budget": { "maxRuns": 150, "maxGameMinutes": 300, "floorFrameCap": 3750, "plateauRuns": 12 },
    "skillModel": { "reactionMs": 150, "aimSdDeg": 6, "aps": 8 },
    "introSkipped": true
  },
  "runs": [ Run, ... ],
  "events": [ Event, ... ],               // all runs, sorted by t, then by the order they were emitted
  "end": { "reason": "victory|max-runs|max-time|plateau", "runs": 41, "frames": 812345, "t": 12997520, "final": Snap }
}
```

## Snap (profile and hero power at one moment)

```jsonc
{ "level": 7, "xp": 120, "gold": 430, "diamonds": 12, "deepest": 23, "highestLink": 21,
  "vaultStacks": 18, "itemsFound": 31, "enemiesSeen": 6,
  "slots": { "weapon": 4, "helmet": 1, "chestplate": 1, "pants": 1, "shoes": 1, "necklace": 1, "ring": 1 },
  "power": { "attack": 41, "maxHealth": 230, "index": 9430 } }   // index = attack x maxHealth
```
`power` comes from `E.computePlayerMaxStats(level, stats, equippedGear, slotUpgradeLevels, activeSkin)`.
`itemsFound` = `profile.discoveredItems.length`. `enemiesSeen` = the size of the campaign's own set of seen kinds.

## Run

```jsonc
{ "run": 3, "startFloor": 11, "t0": 412000, "t1": 655000, "frames": 15187,
  "outcome": "died|extracted|victory|stuck", "lastFloor": 14,
  "start": Snap, "end": Snap,             // end = the profile that is carried to the next run (stuck: = start)
  "samples": [[tRun, floor, hpPct, enemiesAlive, carriedGold, level], ...] }   // every sampleEvery frames while playing
```

## Events

Every event has `{ "t", "run", "floor", "type" }` plus the fields below. A "detect" rule compares the run
state before and after one frame (or one town action). The engine has no event bus.

| type | extra fields | detect |
|------|--------------|--------|
| `run-start`    | `snap` (Snap) | the run is created |
| `floor-start`  | `boss` bool, `sector` (biome id), `enemies` n, `challenge`: {`hpMed`, `dmgMed`, `bossHp`, `hitsToKill`, `hitsToDie`} | a run starts, or `roomIndex` changes. Medians over non-boss enemies with damage > 0, the same as `bots/power.test.ts` |
| `floor-clear`  | `seconds`, `hpPct`, `minHpPct`, `kills` | status becomes `floor-clear` or `victory-ending` |
| `descend`      | `keptGold`, `keptGear` | `atFloorClear(run, "descend")` |
| `extract`      | `bankedGold`, `bankedGems`, `bankedGear`, `leftBehind` | `atFloorClear(run, "extract")`; `leftBehind` = `carriedGear.length` after it |
| `death`        | `seconds`, `minHpPct`, `keptGold` (40%), `killer` (kind of the nearest enemy or `"shot"`), `boss` bool | status becomes `defeated` |
| `stuck`        | `seconds`, `enemiesLeft`, `where` (the `stuckAt` string from `bots/play.ts`) | the floor frame cap is hit |
| `victory`      | `snap` | status becomes `victory-ending` (floor 100 boss) |
| `level-up`     | `from`, `to` | `player.level` goes up (one event per level; `to = from + 1`) |
| `loot`         | `kind` gold/gem/gear; gold/gem: `amount`; gear: `rarity`, `slot`, `baseKey`, `isNew` bool | `carriedGold` / `carriedDiamonds` / `carriedGear.length` goes up. `isNew` = `baseKey` was not in `discoveredItems` at run start or earlier in this campaign |
| `chest`        | `rarity`, `mimic` bool | `currentRoom.rareChest.opened` turns true, or a `mimic` enemy appears |
| `prop-break`   | `kind` | a prop's `broken` turns true |
| `boss-start`   | `name`, `bossHp`, `heroHpPct` | status `boss-intro` changes to `playing` |
| `boss-win`     | `name`, `seconds`, `hpPct`, `tryNo` (attempts at this boss so far, this one included) | `lastBossEvent.bossFloor` changes to this floor |
| `first-seen`   | `what` enemy/item/boss/sector, `id` | the first time in the campaign: an enemy kind within 150 px, an item `baseKey`, a boss name, a sector id |
| `near-death`   | `hpPct` | hp < 15% of max. Re-armed only after hp > 30% again |
| `town`         | `action` equip/upgrade/sell, equip: `changed` n slots; upgrade: `slot`, `levels`, `gold`; sell: `stacks`, `gold`; `powerBefore`, `powerAfter` | a town-phase action that changed the profile |
| `plateau`      | `runs` | the campaign stops because of the plateau rule |

Order inside one frame: `level-up`, `loot`, `chest`, `prop-break`, `first-seen`, `near-death`, then
the status events (`floor-clear` / `death` / `victory` / `stuck`). The town events come after the run's
last event and before the next `run-start`.

## Version `signal-field-trace/1.1` (field trips)

A field trip (`gauntlet.mjs field --trip <area>`, an area file in `playtest/areas/`) writes `/1.1`: everything in
`/1`, plus:
- `meta.area` (the area name), `meta.start` (the area's `start` block or `null`: `floor`, `level`, `gold`,
  `upgrades`, `gear`), `meta.stopAt` (`{ floor }` or `null`);
- a new `end.reason` value `"goal"`: the `stopAt` floor was cleared (that floor-clear banks the haul with EXTRACT,
  so the last run's outcome is `extracted`).

The default Field Test (no `--trip`) still writes `/1`, byte for byte as before. `metrics.mjs` reads both.

## Size

At ~1 sample per game-second, a 300-game-minute campaign is about 18k samples (~1 MB). `out/field.json`
holds the metrics and `meta` only, not the traces.
