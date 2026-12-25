// One slice of the replay fuzz, run as its own process so slices can run side by side. Started by runner/fuzz.mjs only.
import { runVitest } from "./launch.mjs";
const job = JSON.parse(process.argv[2]);
const r = runVitest(job);
process.exit(r.error ? 2 : 0);
