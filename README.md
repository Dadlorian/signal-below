<p align="center">
  <img src="project-bolt-stackblitz-starters-kppnjtxg/project/docs/img/game.png" alt="The Signal Below: the title card over the first floor of the buried complex" width="860">
</p>

<h1 align="center">THE SIGNAL BELOW</h1>
<p align="center"><b>Something is still transmitting.</b></p>

<p align="center">
  <a href="https://signal.gamelab.link"><b>▶ PLAY NOW · signal.gamelab.link</b></a><br>
  <sub>Free · no account · runs in your browser · keyboard + mouse</sub>
</p>

---

A surveyor went missing beneath the ridge. You followed their distress signal into a buried complex, and the entrance sealed behind you.

**100 floors down, something is still sending that signal.** Go find out what.

## What you're in for

- 🏚️ **100 floors, never the same twice.** Every run builds a brand-new dungeon from dice rolls.
- 💀 **A named boss every 10th floor, each with its own move.** Start with **VANCE-01, the Iron Warden**, and its shockwave slam. The **Signal Sovereign** waits on Floor 100.
- 🔗 **Beat a boss, unlock a Signal Link.** Next run, warp straight back to that floor.
- 🛡️ **Wardens hit harder.** Watch the wind-up, then dodge or guard at the right moment.
- 💎 **Loot from Common to Legendary.** Better gear equips itself automatically, and the deeper you go, the luckier the drops.
- 🔧 **Fuse duplicates.** Three of a kind become one stronger one: 3 → 9 → 27.
- 🧑‍🚀 **Unlock new suits.** There are 10, one every 10 floors. Reach the floor and it's yours.
- 🚪 **Bank it or risk it.** After every cleared floor, extract and bank your loot, or descend for more. Fall in battle and you lose everything you didn't bank.
- 🔥 **Beat Floor 100?** Overdrive mode keeps going.
- 🎨 **New in v3.0:** all-new pixel art for the surveyor, the bosses, the enemies and the rooms.

## Controls

| Action | Keys |
|---|---|
| Move | `W` `A` `S` `D` |
| Slash | `Left click` or `J` |
| Guard | `Right click`, `K` or `Shift` |
| Dodge | `Space` |
| Charge slash (2x damage) | Hold `Left click` or `J` for 0.9 seconds |
| Armory & Field Book | `I` to open, `Q` to close |
| Interact | `E` (open chests) |
| Next floor | Clear the room, then walk into the Extraction Lift on the right |

## The loot math (straight from the code)

Every drop rolls 0 to 100, plus a depth bonus of half a point per floor (it maxes out at 44, on floor 88). Here's what that means:

| Floor | Common | Uncommon | Rare | Epic | Legendary |
|---|---|---|---|---|---|
| 1 | 51.5% | 28% | 20.5% | 0% | **0%** |
| 25 | 39.5% | 28% | 22% | 10.5% | **0%** |
| 50 | 27% | 28% | 22% | 20% | **3%** |
| 75 | 14.5% | 28% | 22% | 20% | **15.5%** |
| 88+ | 8% | 28% | 22% | 20% | **22%** |

> Legendary gear **can't drop until floor 45**. How deep are you willing to go for it?

## Challenge the squad

Your best run is saved in your browser. **Screenshot it and drop it in the group chat.**

- Who can survive the **Guardian Chamber** on floor 10?
- Who's first to bank a **Legendary**?
- Who actually reaches the **Signal Sovereign**?

<p align="center">
  <img src="project-bolt-stackblitz-starters-kppnjtxg/project/docs/img/lobby.png" alt="The JB Playnet lobby: Something is still transmitting" width="760">
</p>

## 🔒 Coming soon: the vault

Five more games are already built and locked in the vault, waiting for launch:

**Snake** · **Memory** · **Tic-Tac-Toe** · **2048** · **Zombie Sniper** (3D)

## Peek inside the code

Want to see how it works, or build your own? Start with **[Signal Hacker](https://signal.gamelab.link/docs/)**, an interactive guide to this game's code in 11 stages: the game loop, the loot dice, the room generator, the save file, the vault, and a board of real bugs you can hunt.

<p align="center">
  <img src="project-bolt-stackblitz-starters-kppnjtxg/project/docs/img/guide.png" alt="Signal Hacker: You built a game. Now learn to hack it." width="760">
</p>

Then open the **[Field Manual](https://signal.gamelab.link/docs/field-manual.html)**, the map of how the whole game fits together: the front door, the screen, the heartbeat, the world builder and the save file. Each floor starts with a short version you can read in ten seconds, and a "Want to know more?" tab opens the detail when you're curious.

<p align="center">
  <img src="project-bolt-stackblitz-starters-kppnjtxg/project/docs/img/manual.png" alt="Field Manual: You built an arcade. Here's what's inside it." width="760">
</p>

## Run it yourself

You'll need [Node.js](https://nodejs.org/).

```bash
cd project-bolt-stackblitz-starters-kppnjtxg/project
npm install
npm run dev
```

Then open the address it prints (usually `http://localhost:5173`).

## 📰 What's new

### v6.1 · The Bosses Fight Back

- 🧊 **Floor 50: icicles show a shadow first.** Move before they land.
- 📦 **Chests open with E.** Some are Mutant Mimics. Careful!
- 👑 **Six bosses learned their special moves.** Floors 10, 20, 30, 40, 60, 100.
- 🧱 **Shots stop at walls and pillars.** Hiding finally works.
- 🎒 **252 new items, themed by sector.** Every sector has its own gear.
- ⚔️ **Chunky new art, and a calmer screen.** Rough icons, goofy swings, no more jumpy top bar. Pickups fade in at the bottom.
- 🪂 **Leave loot behind? Keep a quarter.** DESCEND carries it over.

### v6.0 · The Redraw

- 🎨 **Every character is hand-drawn now.** You, all 8 enemies, all 10 bosses.
- 🗺️ **Each sector has its own room art.** Bunker concrete, lab spills, frozen pipes, lava cracks.
- 🚪 **The exit is a real door.** Clear the room and stairs lead down.
- ⚔️ **Six hand-drawn swords.** Gold for Legendary, pink for Epic, and down the line.
- 📖 **The Field Book got the new art too.** Check the Enemies and Bosses chapters.
- 🖥️ **The game fills your screen.** Same layout, just bigger, with crisp pixels.
- 🏭 **The Training Yard got a glow-up.** Cracked asphalt, pine trees, one very smug dummy.

### v5.0 · Burlap & Burrowers

- 🪆 **Floor 70: Dummy's Revenge.** The training dummy came back. Bigger. Angrier.
- 🐛 **Floor 80: the Burrower Leviathan.** Three burrowers fused into one problem.
- 💣 **Meet the Demo-Drone.** Lit fuse, five seconds. Dash clear!
- ⛏️ **Mutant Burrowers hide until the room's clear.** Then the pickaxe ambush wave erupts.
- 🏭 **Sector 0 is now the Facility Courtyard.** Same warm-up, new name.
- 🌌 **Animated lab backdrop on the menu.** Signal dust drifts behind your suit.

### v4.0 · The Field Book

- 🏭 **Sector 0: the Training Yard.** Four quick drills before you drop in. Skip if you're a pro.
- ⚡ **Hold slash to charge-cleave.** Hold 0.9 seconds for a 2x damage hit.
- 🧑‍🚀 **10 suits, one every 10 floors.** Reach the floor and it unlocks. Each has a perk.
- 📖 **The Surveyor Field Book.** 5 chapters: map, items, suits, enemies, bosses. Press `I`.
- 🧊 **Floor 50: the Cryo Sentinel.** Floor 60 brings the Thermal Titan. Bring layers.
- 🎖️ **Floor 70: Commander Krell.** Then the Forge Overseer on 80, Aegis Prime on 90.
- 🎙️ **Floor 40: Archivist Null.** The keeper of the archives. Don't read his mail.

### v3.0 · Pixels & Husks

- 🎨 **Pixel-art glow-up.** Your suit, the bosses, the enemies, the rooms. All redrawn.
- 🧟 **Meet the Husks.** The old guards got mutated. They're not friendly.
- 🏹 **Husk Archers shoot, then run.** Get close and they bail.
- 🌀 **Husk Phasers teleport.** Watch for the laser line first.
- 💥 **Floor 20: the Riot Architect.** Explosive bolts. Keep moving.
- 🦇 **Floor 30: the Flyer Matriarch.** Two flyers every 3 seconds. Good luck.
- 🎯 **Training deck gets pixels too.** Smack the boss dummy. Warm up first.

### v2.6 · The foundation

- ⚔️ Slay guardians for gold and gems.
- 🔧 Upgrade gear slots for good.
- 🧬 Fuse duplicates: 3 → 9 → 27.
- 📦 Collect all 105 items.

## Where things live

```
project-bolt-stackblitz-starters-kppnjtxg/project/
├─ src/
│  ├─ App.tsx                        lobby, pages, and the router
│  ├─ components/BuriedComplexGame.tsx  the game screen: drawing + controls
│  ├─ assets/sprites/                the hand-drawn pictures: characters, swords, rooms, doors, gear icons, swing effects
│  ├─ config/                        text you can edit: names, lore, items (YAML files)
│  └─ lib/
│     ├─ deep-signal-engine.ts       the brain: rooms, enemies, bosses, loot, every frame
│     ├─ Pixel-skins.ts              the drawing code: suits, bosses, enemies, rooms
│     ├─ sprite-art.ts               loads the hand-drawn pictures and puts them on screen
│     ├─ boss-abilities-*.ts         the special moves of the bosses
│     ├─ mob-abilities.ts            Archer, Phaser and Bandit behaviour
│     ├─ chest-loot.ts, mimic.ts     chests, loot kept on DESCEND, Mutant Mimic
│     ├─ projectile-rules.ts         shots and slashes stop at walls
│     └─ icicle-strike.ts            the floor-50 icicle shadows
└─ docs/                             Signal Hacker + the Field Manual
```

## Built with

React · TypeScript · Vite · HTML canvas · three.js · Tailwind CSS

---

<p align="center"><b>JB Playnet</b> · Found a bug? <a href="https://github.com/Dadlorian/signal-below/issues">Open an issue</a> and it might end up on the bug-hunt board.</p>

---

## THE DADLORIAN RULES

**You're the hacker in this house.** You build stuff that runs on other people's screens. That's real power.

**My job: make sure you don't hurt yourself. Or anyone else.**

> [!IMPORTANT]
> **RULE 0 // YOUR CODE IS YOUR CODE**
>
> I never touch it. No fixes. No cleanup.
> **This is the Way.**

### RULE 1 // WATCH YOUR PACKAGES

> [!WARNING]
> **A new package is a stranger moving into your code.**

Every library is somebody else's code. It runs on *your* laptop. Then in your friends' browsers.

Hackers hide in packages with friendly names. One wrong install can infect your laptop. Then you pass it to everyone who plays.

I scan them. **You should know them too.**

- `package.json` is your list
- Adding a new one? Look it up on npmjs.com first. Who made it? Who uses it?
- Don't need it? **Don't install it.**

### RULE 2 // NEVER TURN TEXT INTO CODE

> [!CAUTION]
> **Text in. Code out. Game over.**

Only a few tricks let outsiders run their code in your game:

```js
eval(...)
new Function(...)
element.innerHTML = someVariable
```

Feed one a sneaky string and they're inside your friend's browser.

Check yourself: `grep -rn "eval(\|new Function(\|innerHTML" src/`

### RULE 3 // NEW CODE DOESN'T RUN UNTIL IT'S SCANNED

That's how real game studios ship. It's called **CI/CD**. Yours looks like this:

```text
ZIP  >  SCAN  >  SEALED BOX  >  TEST COPY  >  LIVE  >  UNDO BUTTON
```

- **SCAN:** I read your code without running it.
- **SEALED BOX:** Docker builds and serves your game. Not my server.
- **LIVE:** Cloudflare is free. It gives your game a real web address, squeezes the files small, and keeps copies close to your friends. That's why it loads fast.
- **UNDO:** every release keeps the last version ready.

> [!NOTE]
> A scan isn't magic. It catches the usual tricks, not everything. **Stay sharp.**

> [!TIP]
> **You're ahead of most people your age.** You know how a game reaches the internet. You know where hackers try to get in. Keep it up.
