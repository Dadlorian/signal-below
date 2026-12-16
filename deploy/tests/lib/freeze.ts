// Law 2 helpers: hand a rule a state it is NOT allowed to edit, and turn "it tried to edit it" into a clear failed check.
import { expect } from "vitest";

const isPlain = (o: any) => { const p = Object.getPrototypeOf(o); return p === Object.prototype || p === null; };

/** Recursively Object.freeze every plain object and array (functions, Maps, Sets and class instances are left alone). Returns the same object. */
export function deepFreeze<T>(x: T): T {
  const seen = new Set<any>();
  const go = (o: any) => {
    if (!o || typeof o !== "object" || seen.has(o)) return;
    seen.add(o);
    if (!Array.isArray(o) && !isPlain(o)) return;
    for (const k of Object.keys(o)) go(o[k]);
    Object.freeze(o);
  };
  go(x);
  return x;
}

/** A frozen deep COPY. Copying first means we never freeze objects the game shares between runs (its own tables and constants). */
export function frozen<T>(x: T): T {
  const memo = new Map<any, any>();
  const copy = (o: any): any => {
    if (!o || typeof o !== "object") return o;
    if (memo.has(o)) return memo.get(o);
    if (Array.isArray(o)) { const a: any[] = []; memo.set(o, a); for (const v of o) a.push(copy(v)); return a; }
    if (!isPlain(o)) return o;
    const c: any = {}; memo.set(o, c); for (const k of Object.keys(o)) c[k] = copy(o[k]); return c;
  };
  return deepFreeze(copy(x));
}

const EDIT_ERROR = /read only property|not extensible|Cannot add property|Cannot delete property|Cannot define property|Cannot assign to read only/i;

/**
 * Run `fn` (a rule being called with frozen input). If the rule tries to edit what it was handed, Node throws a TypeError about a
 * read-only / non-extensible object: that becomes a FAILED check naming the rule. Any other error is NOT turned into a failure
 * (it stays a crash, so it shows BROKEN, not FAIL).
 */
export function noEdit<T>(rule: string, fn: () => T): T {
  try {
    return fn();
  } catch (e: any) {
    if (e instanceof TypeError && EDIT_ERROR.test(String(e.message))) {
      const where = String(e.stack ?? "").split("\n").find((l) => /deep-signal|chest-loot|mimic|ability|rules|utils/.test(l) && !/lib\/freeze/.test(l)) ?? "";
      expect.fail(`${rule} edited the state it was handed (${String(e.message).slice(0, 120)})${where ? ` at${where.trim().replace(/^at/, "")}` : ""}`);
    }
    throw e;
  }
}
