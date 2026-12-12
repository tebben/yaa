// The noises of what Yap plays with: a bug coming out, squashed and struck.
import { type Cue, hiss, tone } from "../antics/cue.ts";

export const POP: Cue = [tone("pulse12", 700, 0, 0.05, 0.02, 1100)];

export const SQUISH: Cue = [
	tone("sine", 320, 0, 0.12, 0.12, 110),
	hiss(0, 0.12, 0.08, "lowpass", 1000, 200),
];

export const WHACK: Cue = [
	tone("triangle", 900, 0, 0.07, 0.06, 300),
	hiss(0, 0.08, 0.06, "bandpass", 2200),
];
