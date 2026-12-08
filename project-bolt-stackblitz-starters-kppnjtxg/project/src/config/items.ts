// Item display names from items.yaml. Built-in names stay in CATALOG_NAMES (engine) and the starter gear (store).
// The id of an entry (the old name in small letters) is what saves remember; only `name` is shown to the player.
// No runtime import of the game here, so the engine and the store can both use this file.
import itemsRaw from "./items.yaml?raw";
import { isMap, loadConfigSection, str } from "./load";

type NameMap = Record<string, string>;
export type ItemNames = { catalog: NameMap; starter: NameMap };

// Catalog names are stored under "slot:rarity:id"; starter names under the starter item id.
export const ITEM_NAMES = loadConfigSection("items", itemsRaw, (parsed, warn): ItemNames => {
  if (!isMap(parsed)) throw new Error("the file must be `slot:` blocks");
  const catalog: NameMap = {};
  const starter: NameMap = {};
  for (const section of Object.keys(parsed)) {
    const body = parsed[section];
    if (section === "starter") {
      if (!isMap(body)) { warn("starter: expected `item-id:` entries"); continue; }
      for (const itemId of Object.keys(body)) {
        const entry = body[itemId];
        const name = isMap(entry) ? str(entry.name, 80) : undefined;
        if (name === undefined) warn(`starter ${itemId}: "name" must be text; the built-in name is kept`);
        else starter[itemId] = name;
      }
      continue;
    }
    if (!isMap(body)) { warn(`${section}: expected rarity blocks (Common, Uncommon ...)`); continue; }
    for (const rarity of Object.keys(body)) {
      const list = body[rarity];
      if (!Array.isArray(list)) { warn(`${section} ${rarity}: expected a list of \`- id:\` entries`); continue; }
      for (const entry of list) {
        const id = isMap(entry) ? str(entry.id, 80) : undefined;
        const name = isMap(entry) ? str(entry.name, 80) : undefined;
        if (id === undefined || name === undefined) warn(`${section} ${rarity}: an entry needs both "id" and "name"; it is skipped`);
        else catalog[`${section}:${rarity}:${id}`] = name;
      }
    }
  }
  return { catalog, starter };
});

function has(map: NameMap | undefined, key: string): boolean {
  return map !== undefined && Object.prototype.hasOwnProperty.call(map, key);
}

/** Display name of a catalog item. `builtInName` is the engine's own name; its lowercase form is the id. */
export function catalogItemName(slot: string, rarity: string, builtInName: string): string {
  const key = `${slot}:${rarity}:${builtInName.toLowerCase()}`;
  return has(ITEM_NAMES.catalog, key) ? ITEM_NAMES.catalog![key]! : builtInName;
}

/** Display name of a starter piece, found by its item id (like "starter-helmet-visor"). */
export function starterItemName(itemId: string, builtInName: string): string {
  return has(ITEM_NAMES.starter, itemId) ? ITEM_NAMES.starter![itemId]! : builtInName;
}
