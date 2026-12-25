# The config folder

These files hold the game's text, so you can change it without touching the code.
The game reads them once when it starts.

| File | What it holds |
|---|---|
| `sectors.yaml` | The name and the short note of each sector (keyed by the sector id, like `outer-bunker`) |
| `items.yaml` | Item names (keyed by item id, never change an id) and the `extra:` list of more items, optionally limited to a range of floors |
| `bosses.yaml` | Each boss's name, title and special-attack name (keyed by the boss id, like `warden-10`) |
| `balance.yaml` | The balance numbers: enemy and boss health and hits, hero growth, healing, rewards, costs. Each number has an allowed range in `balance.ts`; a number outside it is not used (the built-in one is kept) |
| `yaml-lite.ts`, `load.ts`, `sectors.ts`, `bosses.ts`, `index.ts` | The code that reads the files. You don't need to edit these to change text. |

## How to edit

Open a `.yaml` file and change the text between the quotes:

```yaml
outer-bunker:
  name: "OUTER BUNKER"
  ambientNote: "Concrete security perimeter sealed during the Bright Tomorrows evacuation."
```

## The rules

- Indent with **2 spaces**. Never use tabs.
- **Keep the id keys** (`outer-bunker:`, `warden-10:`) exactly as they are. They are how the game finds the entry.
- Keep text in `"double quotes"`. Inside them you can use `:` and `#`. For a `"` inside the text, write `\"`.
- A line that starts with `#` is a note for people. The game ignores it.
- Long text can go on the lines below `|` (keeps line breaks) or `>` (joins the lines into one paragraph):

  ```yaml
  ambientNote: >
    First part of a long note,
    and the rest of it.
  ```
- A typo can't break the game. If a value is wrong or missing, the game uses its built-in text and prints a
  message starting with `[config]` in the browser console (F12). A broken file (for example a tab) means
  the whole file is skipped until you fix it.
- Not allowed: tabs, `&`, `*` or `!` at the start of a value, the same key twice, and `[ ]` or `{ }` lists.

## Seeing your change

- On your laptop (`npm run dev`): save the file and refresh the page.
- On the live site: the text is built into the game files, so a change needs a new build and deploy.
