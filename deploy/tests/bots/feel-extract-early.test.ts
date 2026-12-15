// Game feel for one bot. One file per bot so Vitest runs the four in parallel, each with a fresh engine.
import { feelForBot } from "./play";
feelForBot("extract-early");
