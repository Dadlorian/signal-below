// Loads one config section (one .yaml file) safely.
//
// API (keep it this small):
//   loadConfigSection(name, rawText, validate)  -> frozen cleaned object, or {} on any error
//   configWarnings                              -> every problem found, as plain sentences
//   str(v, max)                                 -> trimmed non-empty text, or undefined
//   pickStrings(obj, keys, warn?, max?)         -> only the keys that hold good text
//   byId(parsed, warn, pickOne)                 -> { id: cleaned entry } for files keyed by id
//   reportUnknownIds(name, section, knownIds)   -> warn about ids in a file the game does not have
//
// The game always keeps its built-in values. A config value replaces one only when it
// is present and valid, so a typo falls back to the built-in text instead of a blank game.

import { parseYamlLite } from "./yaml-lite";

/** Every config problem found at startup, newest last. Shown in the dev console only. */
export const configWarnings: string[] = [];

/** Collects a non-fatal problem (the rest of the section still loads). */
export type ConfigWarn = (message: string) => void;

const SHOW_IN_CONSOLE = Boolean(import.meta.env?.DEV);

function record(message: string): void {
  configWarnings.push(message);
  if (SHOW_IN_CONSOLE) console.warn(`[config] ${message}`);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/**
 * Parse `rawText` (the YAML file's text), clean it with `validate`, deep-freeze it.
 * `validate(parsed, warn)` returns the cleaned object or throws. Call `warn(msg)` for a single
 * bad value you skipped. On ANY thrown error the whole section is {} (all built-ins kept).
 * `name` is the file name without .yaml; it starts every warning.
 */
export function loadConfigSection<T extends object>(
  name: string,
  rawText: string,
  validate: (parsed: unknown, warn: ConfigWarn) => T,
): Readonly<Partial<T>> {
  const warn: ConfigWarn = (message) => record(`${name}.yaml: ${message}`);
  try {
    const parsed = parseYamlLite(rawText);
    if (parsed === null) return Object.freeze({}) as Partial<T>; // empty file: nothing to change
    const cleaned = validate(parsed, warn);
    if (cleaned === null || typeof cleaned !== "object") throw new Error("the checker did not return an object");
    return deepFreeze(cleaned) as Readonly<Partial<T>>;
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    record(`${name}.yaml was not used, the game keeps its built-in values (${why})`);
    return Object.freeze({}) as Partial<T>;
  }
}

/** True for a `key: value` map (not a list, not null). */
export function isMap(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** Text that is not empty after trimming and at most `max` characters; numbers become text. Else undefined. */
export function str(v: unknown, max = 600): string | undefined {
  const s = typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : undefined;
  if (s === undefined || s === "" || s.length > max) return undefined;
  return s;
}

/** Copy only the listed keys that hold good text (see `str`). A present but bad value is skipped and warned. */
export function pickStrings<K extends string>(
  obj: unknown,
  keys: readonly K[],
  warn?: ConfigWarn,
  max = 600,
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!isMap(obj)) {
    warn?.("expected `key: value` lines here");
    return out;
  }
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === null) continue;
    const s = str(obj[key], max);
    if (s === undefined) warn?.(`"${key}" must be text of 1 to ${max} characters; the built-in text is kept`);
    else out[key] = s;
  }
  for (const key of Object.keys(obj)) {
    if (!(keys as readonly string[]).includes(key)) warn?.(`"${key}" is not a setting here and is ignored (allowed: ${keys.join(", ")})`);
  }
  return out;
}

/**
 * For files shaped `some-id:` + indented settings. Calls `pickOne(entry, warnForThisId)` for every id
 * and keeps the results that are not undefined. Throws if the file is not a map.
 */
export function byId<V>(
  parsed: unknown,
  warn: ConfigWarn,
  pickOne: (entry: unknown, warn: ConfigWarn) => V | undefined,
): Record<string, V> {
  if (!isMap(parsed)) throw new Error("the file must be a list of `id:` entries");
  const out: Record<string, V> = {};
  for (const id of Object.keys(parsed)) {
    const v = pickOne(parsed[id], (message) => warn(`${id}: ${message}`));
    if (v !== undefined) out[id] = v;
  }
  return out;
}

/** Warn once for every id in a loaded section that the game does not know (usually a typo). */
export function reportUnknownIds(name: string, section: object, knownIds: readonly string[]): void {
  for (const id of Object.keys(section)) {
    if (!knownIds.includes(id)) record(`${name}.yaml: "${id}" is not a known id, so it is ignored (known: ${knownIds.join(", ")})`);
  }
}
