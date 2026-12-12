// The noises more than one antic makes, or Yap makes about them, and the
// ones its special moves and a bite make, which a game plays as its own.
import { type Cue, hiss, midi, tone } from "./cue.ts";

// The whip's snap: a bright click of noise over a quick zip up.
export const CRACK: Cue = [
	hiss(0, 0.05, 0.12, "highpass", 4000),
	tone("triangle", 1200, 0, 0.06, 0.05, 2600),
];

// The dino's charge: a stamp and a snort, the low end of a stampede.
export const CHARGE: Cue = [
	tone("sine", 110, 0, 0.18, 0.18, 50),
	hiss(0, 0.22, 0.08, "lowpass", 900, 250),
	tone("pulse", 180, 0.02, 0.16, 0.035, 120),
];

export const OUCH: Cue = [tone("pulse", 520, 0, 0.18, 0.05, 160)];

// A gem taken, here and in the tower: two bright pings.
export const GEM: Cue = [
	tone("pulse12", 1175, 0, 0.06, 0.04),
	tone("pulse12", 1568, 0.05, 0.1, 0.04),
];

// A combo's multiplier going up: a quick rising run, brighter than a gem.
export const COMBO: Cue = [76, 79, 83, 88].map((note, k) =>
	tone("pulse25", midi(note), k * 0.04, 0.09, 0.04),
);

export const PSSHT: Cue = [hiss(0, 0.35, 0.09, "highpass", 3500, 6000)];

export const GULP: Cue = [tone("sine", 320, 0, 0.12, 0.14, 140)];

export const BURP: Cue = [
	tone("pulse", 120, 0, 0.65, 0.1, 70, 0.09),
	hiss(0, 0.5, 0.05, "lowpass", 500, 200),
];

export const CRUSH: Cue = [
	hiss(0, 0.12, 0.08, "bandpass", 1600),
	tone("pulse12", 260, 0, 0.08, 0.03, 120),
];

export const TOSS: Cue = [hiss(0, 0.2, 0.06, "bandpass", 700, 2600)];

export const YEET: Cue = [
	hiss(0, 0.45, 0.08, "bandpass", 500, 3500),
	tone("pulse25", 300, 0, 0.4, 0.06, 1400),
];

// Something hitting the screen's glass.
export const CLONK: Cue = [
	tone("sine", 190, 0, 0.3, 0.26, 80),
	tone("triangle", 940, 0, 0.09, 0.08),
	hiss(0, 0.25, 0.1, "lowpass", 1400, 300),
];

// Something soft hitting the screen's glass and sticking.
export const SPLAT: Cue = [
	hiss(0, 0.18, 0.12, "lowpass", 900, 200),
	tone("sine", 260, 0, 0.14, 0.1, 90),
];

// Litter landing.
export const CLINK: Cue = [
	tone("triangle", 1800, 0, 0.05, 0.04),
	tone("triangle", 2500, 0.03, 0.05, 0.03),
];

export const STRIKE: Cue = [
	hiss(0, 0.04, 0.08, "highpass", 6000),
	hiss(0.03, 0.25, 0.02, "bandpass", 2000),
];

export const PUFF: Cue = [hiss(0, 0.7, 0.06, "lowpass", 900, 250)];

export const FLICK: Cue = [tone("pulse12", 1400, 0, 0.03, 0.03)];

export const MUNCH: Cue = [
	hiss(0, 0.07, 0.08, "bandpass", 1300),
	hiss(0.1, 0.07, 0.07, "bandpass", 1100),
];

export const SPIT: Cue = [
	tone("pulse25", 820, 0, 0.12, 0.05, 200),
	hiss(0, 0.1, 0.06, "bandpass", 2600),
];

export const RIP: Cue = [hiss(0, 0.32, 0.1, "highpass", 2000, 7000)];

export const BOING: Cue = [tone("sine", 200, 0, 0.28, 0.12, 720, 0.04)];

export const VROOM: Cue = [
	tone("pulse", 70, 0, 0.7, 0.07, 230),
	hiss(0, 0.6, 0.04, "lowpass", 400, 1200),
];

export const BACKFIRE: Cue = [
	hiss(0, 0.16, 0.24, "lowpass", 1400, 200),
	tone("sine", 95, 0, 0.18, 0.2, 40),
];

export const SNICKER: Cue = [700, 640, 700, 600].map((note, k) =>
	tone("pulse25", note, k * 0.1, 0.06, 0.035),
);
