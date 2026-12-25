// WHOLE GAME: today's Field Test. Every player from a fresh save, as far as they get.
// This one is special (core: true): its players, seeds and time limits are kept in the Field Test's own code
// (deploy/tests/field/jobs.mjs and BUDGETS in campaign.ts), so the main report stays the same. The other lines
// in this file are not used. Run it with:  node playtest/playtest.mjs   (or: run whole-game)
import type { Area } from "@field/kit";

const area: Area = {
  name: "whole-game",
  about: "today's Field Test: every player from a fresh save, as far as they get",
  core: true,
};
export default area;
