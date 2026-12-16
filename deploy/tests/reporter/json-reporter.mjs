// Vitest reporter: writes out/results-<label>.json from the meta that check() sets. The runner's print.mjs turns that into the report.
// Vitest 4.1.12 API: onTestRunEnd(testModules, unhandledErrors, reason); testModule.children.allTests(); testCase.meta(); testCase.result().
import fs from "node:fs";
import path from "node:path";

const firstLine = (e) => String(e?.message ?? e ?? "").split("\n")[0].slice(0, 300);

export default class GauntletReporter {
  onTestRunEnd(testModules, unhandledErrors, reason) {
    const outDir = process.env.GAUNTLET_OUT;
    if (!outDir) return;
    const label = process.env.GAUNTLET_LABEL || "here";
    const rows = [];
    for (const mod of testModules) {
      const file = (mod.relativeModuleId ?? mod.moduleId ?? "").replace(/\\/g, "/");
      const errs = typeof mod.errors === "function" ? mod.errors() : [];
      if (errs.length) rows.push({ name: `(file would not load) ${file}`, file, area: null, group: "rules", result: "broken", ifBroken: "A check file crashed before it could run, so its rules are not being checked.", error: firstLine(errs[0]) });
      for (const t of mod.children.allTests()) {
        const meta = t.meta();
        const state = t.result().state;
        let result = meta.result;
        if (!result) result = state === "passed" ? "ok" : state === "skipped" ? "skipped" : "broken"; // not written with check(): a failure is a broken check
        // a test that failed in Vitest can never count as ok
        if (state === "failed" && (result === "ok" || result === "now-passes")) result = "broken";
        if (state === "failed" && !meta.error) meta.error = firstLine(t.result().errors?.[0]);
        rows.push({ name: t.name, file, area: meta.area ?? null, group: meta.group ?? "rules", law: meta.law ?? null, result, ifBroken: meta.ifBroken ?? "", error: meta.error, openNote: meta.openNote, missing: meta.missing, feel: meta.feel, ms: Math.round(t.diagnostic?.()?.duration ?? 0) });
      }
    }
    for (const e of unhandledErrors ?? []) rows.push({ name: "(error outside any check)", file: "", area: null, group: "rules", result: "broken", ifBroken: "Something crashed while the checks ran.", error: firstLine(e) });
    if (reason === "interrupted") rows.push({ name: "(run was interrupted)", file: "", area: null, group: "rules", result: "broken", ifBroken: "The run did not finish.", error: "interrupted" });
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `results-${label}.json`), JSON.stringify({ label, reason, when: Date.now(), rows }, null, 1));
  }
}
