// Five fake checks that prove the Gauntlet reports truthfully. The name ends with the label the report must show.
import { expect } from "vitest";
import { check } from "../lib/check";

check({ name: "selftest: a rule that holds => ok", area: "world", ifBroken: "(fake) nothing", run: () => { expect(1 + 1).toBe(2); } });
check({ name: "selftest: a rule that breaks => FAIL", area: "controls", ifBroken: "(fake) this is how a real broken rule looks", run: () => { expect(1 + 1).toBe(3); } });
check({ name: "selftest: a known problem still there => OPEN", area: "combat", ifBroken: "(fake) known problem", open: "fake known problem", group: "open", run: () => { expect("bug").toBe("fixed"); } });
check({ name: "selftest: a known problem that got fixed => now-passes", area: "combat", ifBroken: "(fake) known problem", open: "fake, already fixed", group: "open", run: () => { expect(2).toBe(2); } });
check({ name: "selftest: a check that crashes => BROKEN", area: "rewards", ifBroken: "(fake) a crash is never reported as a known problem", open: "fake: must NOT be shown as OPEN", group: "open", run: () => { (undefined as any).boom(); } });
check({ name: "selftest: a check for a missing export => not-in-version", area: "rewards", ifBroken: "(fake)", needs: ["thisDoesNotExistAnywhere"], run: () => { throw new Error("must not run"); } });
