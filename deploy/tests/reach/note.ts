// Writes the plain-words "what was and was not seen" list to out/reach-<name>.txt (the folder the Gauntlet already uses for its reports).
import fs from "node:fs";
import path from "node:path";

export function writeNote(name: string, lines: string[]): void {
  console.log(lines.join("\n"));
  const dir = process.env.GAUNTLET_OUT;
  if (!dir) return;
  try { fs.writeFileSync(path.join(dir, `reach-${name}.txt`), lines.join("\n") + "\n"); } catch { /* the note is a bonus; never fail a check for it */ }
}
