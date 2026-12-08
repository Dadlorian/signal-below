// Player-visible one-line texts from messages.yaml, keyed by a short stable key (like chest.vault_full).
// Built-in text stays at each call site: msg(key, builtIn, vars) returns the YAML text only when it is valid.
import messagesRaw from "./messages.yaml?raw";
import { isMap, loadConfigSection } from "./load";

const MAX_MESSAGE_LENGTH = 400;

export const MESSAGE_TEXT = loadConfigSection("messages", messagesRaw, (parsed, warn) => {
  if (!isMap(parsed)) throw new Error("the file must be a list of `key: \"text\"` lines");
  const out: Record<string, string> = {};
  for (const key of Object.keys(parsed)) {
    const v = parsed[key];
    // Not trimmed on purpose: a few texts end with a space that must be kept.
    if (typeof v === "string" && v !== "" && v.length <= MAX_MESSAGE_LENGTH) out[key] = v;
    else warn(`"${key}" must be text of 1 to ${MAX_MESSAGE_LENGTH} characters; the built-in text is kept`);
  }
  return out;
}) as Readonly<Record<string, string>>;

/**
 * The text for `key` from messages.yaml, or `builtIn` when the key is missing or invalid.
 * `{name}` in the YAML text is replaced from `vars`; if a `{name}` has no value in `vars`, `builtIn` is used.
 */
export function msg(key: string, builtIn: string, vars?: Readonly<Record<string, string | number>>): string {
  if (!Object.prototype.hasOwnProperty.call(MESSAGE_TEXT, key)) return builtIn;
  let complete = true;
  const text = MESSAGE_TEXT[key]!.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (vars && Object.prototype.hasOwnProperty.call(vars, name)) return String(vars[name]);
    complete = false;
    return whole;
  });
  return complete ? text : builtIn;
}
