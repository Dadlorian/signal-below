// The five engine laws. THE ONLY PLACE a law's name or plain sentence lives (the report, the help page and the grid read it from here).
// kind "run": measured by checks (check({ law: N })).  kind "scan": measured by the static scan (out/shape.json), signals only, never proof.
export const LAWS = [
  { id: 1, short: "STATE", name: "STATE IS VALID", kind: "run",
    plain: "Whatever happens, the numbers stay sane: gold is never negative, health stays between 0 and its max, nothing turns into NaN." },
  { id: 2, short: "NO EDIT", name: "RULES DON'T EDIT WHAT YOU HAND THEM", kind: "run",
    plain: "A rule takes the old state and gives back a new one. It must not change the old one on the way (no push, no sort, no x.gold += 1 on what it was given)." },
  { id: 3, short: "REPEAT", name: "SAME SEED, SAME GAME", kind: "run",
    plain: "Start from the same seed and press the same buttons and you get exactly the same game. A different seed should give a different one." },
  { id: 4, short: "ONE PLACE", name: "EACH NUMBER LIVES IN ONE PLACE", kind: "scan",
    plain: "A number like a price or a damage value is written down once and used from there, not copied into many places that can drift apart." },
  { id: 5, short: "SCREEN", name: "THE SCREEN ONLY SHOWS, THE ENGINE DECIDES", kind: "scan",
    plain: "The screen code draws what the engine says. Rules about gold, damage or loot are decided in the engine, not in the screen." },
];
export const LAW_IDS = LAWS.map((l) => l.id);
export const lawById = (id) => LAWS.find((l) => l.id === Number(id));
