// Color for the report. Same on Windows 11 and Linux: standard color codes through Node's built-in util.styleText.
// Off automatically when the output is a file or pipe, when NO_COLOR is set, or with --no-color. FORCE_COLOR=1 turns it on.
import { styleText } from "node:util";

let forcedOff = false;
export function setNoColor(v) { forcedOff = !!v; }
export function colorOn() {
  if (forcedOff || process.env.NO_COLOR) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== "0") return true;
  return Boolean(process.stdout.isTTY);
}
const paint = (fmt, s) => (colorOn() ? styleText(fmt, s, { validateStream: false }) : s);

/** Colors one cell of the engine-laws grid (already padded). */
export function colorCell(sym, padded) {
  if (!colorOn()) return padded;
  if (sym === "ok" || sym === "clear") return paint("green", padded);
  if (sym === "FAIL") return paint(["bold", "red"], padded);
  if (sym === "BROKEN") return paint(["bold", "magenta"], padded);
  if (sym === "open" || /hints?$/.test(sym)) return paint("yellow", padded);
  return paint("dim", padded);
}

/** Colors one report line by what it starts with. Plain text stays readable without color. */
export function colorLine(line) {
  if (!colorOn()) return line;
  const t = line.trimStart();
  const lead = line.slice(0, line.length - t.length);
  if (t.startsWith(">> FAIL")) return lead + paint(["bold", "white", "bgRed"], t.split("\n")[0]);
  if (t.startsWith(">> BROKEN")) return lead + paint(["bold", "white", "bgMagenta"], t);
  if (/^If this breaks:|^\(/.test(t) && lead.length >= 6) return lead + paint("dim", t);
  if (t.startsWith("NOW-PASSES")) return lead + paint(["bold", "green"], t);
  if (t.startsWith("OPEN")) return lead + paint("yellow", t);
  if (/^\[\d\]|^\[[a-z]+\]/.test(t)) return lead + t.replace(/(\d+ ok)/, (m) => paint("green", m)).replace(/(\d+ FAIL)/, (m) => paint(["bold", "red"], m)).replace(/(\d+ n\/a)/, (m) => paint("dim", m));
  const tr = /^(\s+)([A-Z][A-Z ]*?)(\s{2,})(\d+)(\s+)(\d+)(\s+)(\d+)$/.exec(line);
  if (tr) { const [, a, name, g1, pass, g2, fail, g3, open] = tr; return a + paint(name === "TOTAL" ? "bold" : "reset", name) + g1 + paint("green", pass) + g2 + (Number(fail) ? paint(["bold", "red"], fail) : paint("dim", fail)) + g3 + (Number(open) ? paint("yellow", open) : paint("dim", open)); }
  if (t.startsWith("RULES")) return paint("bold", line).replace(/(\d+ ok)/, "$1").replace(/ 0 FAIL/, " 0 FAIL");
  if (t.startsWith("ENGINE LAWS")) return paint("bold", line);
  if (t.startsWith("STILL OPEN")) return paint(["bold", "yellow"], line);
  if (t.startsWith("BROKEN CHECKS")) return /BROKEN CHECKS 0/.test(t) ? paint("bold", line) : paint(["bold", "magenta"], line);
  if (t.startsWith("REACHABILITY") || t.startsWith("GAME FEEL")) return paint("bold", line);
  if (t.startsWith("Verdict:")) return paint(/pass\.$|pass /.test(t) && !/except|BROKEN/.test(t) ? ["bold", "green"] : ["bold", "red"], line);
  if (t.startsWith("NOT covered:")) return paint("dim", line);
  if (t.startsWith("The Gauntlet")) return paint(["bold", "cyan"], line);
  return line;
}
export const colorize = (text) => (colorOn() ? text.split("\n").map(colorLine).join("\n") : text);
