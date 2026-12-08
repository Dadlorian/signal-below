// Item display names from items.yaml. Built-in names stay in CATALOG_NAMES (engine) and the starter gear (store).
// The id of an entry (the old name in small letters) is what saves remember; only `name` is shown to the player.
// No runtime import of the game here, so the engine and the store can both use this file.
import itemsRaw from "./items.yaml?raw";
import { isMap, loadConfigSection, str } from "./load";

type NameMap = Record<string, string>;
export type ItemNames = { catalog: NameMap; starter: NameMap; extra: readonly ExtraItem[] };

const EXTRA_SLOTS: readonly string[] = ["weapon", "helmet", "chestplate", "pants", "shoes", "necklace", "ring"];
const EXTRA_RARITIES: readonly string[] = ["Common", "Uncommon", "Rare", "Epic", "Legendary"];

/** One extra item from the `extra:` list. Floors are optional: no range = it can drop on any floor. */
export type ExtraItem = {
  slot: string;
  rarity: string;
  id: string;
  name: string;
  minFloor?: number;
  maxFloor?: number;
};

function floorValue(v: unknown): number | undefined | null {
  if (v === undefined || v === null) return undefined; // not given
  if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 9999) return v;
  return null; // given but bad
}

/**
 * Checks the `extra:` list. Bad entries are skipped with a warning; the good ones still load.
 * `builtInIds` = ids of the 105 built-in items (an extra may not reuse one). Never throws.
 */
export function validateExtraItems(list: unknown, builtInIds: ReadonlySet<string>, warn: (message: string) => void): ExtraItem[] {
  const out: ExtraItem[] = [];
  if (!Array.isArray(list)) { warn("extra: expected a list of `- slot:` entries; it is skipped"); return out; }
  const seen = new Set<string>();
  list.forEach((entry, i) => {
    const where = `extra entry ${i + 1}`;
    if (!isMap(entry)) { warn(`${where}: expected slot, rarity, id and name; it is skipped`); return; }
    const slot = typeof entry.slot === "string" ? entry.slot.trim() : "";
    const rarity = typeof entry.rarity === "string" ? entry.rarity.trim() : "";
    if (!EXTRA_SLOTS.includes(slot)) { warn(`${where}: slot "${String(entry.slot)}" is not a known slot; it is skipped`); return; }
    if (!EXTRA_RARITIES.includes(rarity)) { warn(`${where}: rarity "${String(entry.rarity)}" is not a known rarity; it is skipped`); return; }
    const id = typeof entry.id === "string" ? entry.id.trim() : undefined;
    if (id === undefined || id === "" || id.length > 60 || id !== id.toLowerCase()) { warn(`${where}: "id" must be 1-60 characters in small letters; it is skipped`); return; }
    if (builtInIds.has(id)) { warn(`${where}: id "${id}" is already a built-in item; it is skipped`); return; }
    if (seen.has(id)) { warn(`${where}: id "${id}" is used twice; the later one is skipped`); return; }
    const name = typeof entry.name === "string" ? entry.name.trim() : undefined;
    if (name === undefined || name === "" || name.length > 60) { warn(`${where} (${id}): "name" must be 1-60 characters; it is skipped`); return; }
    const minFloor = floorValue(entry.minFloor);
    const maxFloor = floorValue(entry.maxFloor);
    if (minFloor === null || maxFloor === null) { warn(`${where} (${id}): minFloor and maxFloor must be whole numbers from 1 to 9999; it is skipped`); return; }
    if (minFloor !== undefined && maxFloor !== undefined && minFloor > maxFloor) { warn(`${where} (${id}): minFloor is above maxFloor; it is skipped`); return; }
    seen.add(id);
    const item: ExtraItem = { slot, rarity, id, name };
    if (minFloor !== undefined) item.minFloor = minFloor;
    if (maxFloor !== undefined) item.maxFloor = maxFloor;
    out.push(item);
  });
  return out;
}

// Catalog names are stored under "slot:rarity:id"; starter names under the starter item id.
export const ITEM_NAMES = loadConfigSection("items", itemsRaw, (parsed, warn): ItemNames => {
  if (!isMap(parsed)) throw new Error("the file must be `slot:` blocks");
  const catalog: NameMap = {};
  const starter: NameMap = {};
  let extraRaw: unknown;
  for (const section of Object.keys(parsed)) {
    const body = parsed[section];
    if (section === "extra") { extraRaw = body; continue; }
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
  // The built-in ids are the ids listed in the slot blocks above (the engine checks its own list again).
  const builtInIds = new Set(Object.keys(catalog).map((key) => key.split(":").slice(2).join(":")));
  const extra = extraRaw === undefined ? [] : validateExtraItems(extraRaw, builtInIds, warn);
  return { catalog, starter, extra };
});

/** Extra items from the `extra:` section (frozen). Empty when the section is missing or the file is unusable. */
export const EXTRA_ITEMS: readonly ExtraItem[] = ITEM_NAMES.extra ?? [];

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
