// Game identity text (game.yaml) and screen labels (ui.yaml), looked up by "section.name".
// The built-in text stays at the place of use; a YAML value replaces it only when present and valid.
import gameRaw from "./game.yaml?raw";
import uiRaw from "./ui.yaml?raw";
import { isMap, loadConfigSection, str } from "./load";

type Flat = Record<string, string>;

/** Turns `section:` + indented `name: "text"` into { "section.name": "text" }; skips bad values with a warning. */
function flatten(parsed: unknown, warn: (m: string) => void): Flat {
  if (!isMap(parsed)) throw new Error("the file must be `section:` blocks of `name: \"text\"` lines");
  const out: Flat = {};
  for (const section of Object.keys(parsed)) {
    const block = parsed[section];
    if (!isMap(block)) {
      warn(`"${section}" must be a block of \`name: "text"\` lines and is ignored`);
      continue;
    }
    for (const name of Object.keys(block)) {
      const s = str(block[name]);
      if (s === undefined) warn(`${section}.${name} must be text of 1 to 600 characters; the built-in text is kept`);
      else out[`${section}.${name}`] = s;
    }
  }
  return out;
}

export const GAME_TEXT = loadConfigSection("game", gameRaw, flatten) as Readonly<Flat>;
export const UI_TEXT = loadConfigSection("ui", uiRaw, flatten) as Readonly<Flat>;

/** Text from ui.yaml for `key` ("section.name"), or `builtIn` when it is missing or not valid. */
export function ui(key: string, builtIn: string): string {
  return Object.prototype.hasOwnProperty.call(UI_TEXT, key) ? UI_TEXT[key] : builtIn;
}

/** Text from game.yaml for `key` ("section.name"), or `builtIn` when it is missing or not valid. */
export function game(key: string, builtIn: string): string {
  return Object.prototype.hasOwnProperty.call(GAME_TEXT, key) ? GAME_TEXT[key] : builtIn;
}

/** The version number, written once in game.yaml (version.number). Labels are built from it. */
export const GAME_VERSION = game("version.number", "6.1");
