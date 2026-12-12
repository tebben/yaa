// Warp's sounds, as data the games' sound plays: a ring's chime that climbs
// a scale with each one in a row, crystal breaking, a near miss, the start,
// hyperspace in and out, and a new zone.
import { type Cue, hiss, midi, tone } from "../antics/cue.ts";

// E minor's pentatonic, from E5.
const SCALE = [76, 79, 81, 83, 86];

// The `count`th ring in a row: up the scale, an octave each time round,
// no higher than two.
export const ringCue = (count: number): Cue => {
	const n = Math.max(0, count - 1);
	const note =
		(SCALE[n % SCALE.length] ?? 76) +
		12 * Math.min(2, Math.floor(n / SCALE.length));
	return [
		tone("pulse25", midi(note), 0, 0.06, 0.035),
		tone("triangle", midi(note + 12), 0.035, 0.14, 0.03),
	];
};

export const HEART: Cue = [76, 83, 88].map((note, k) =>
	tone("triangle", midi(note), k * 0.07, 0.16, 0.05),
);

export const SMASH: Cue = [
	hiss(0, 0.32, 0.07, "highpass", 5200, 1400),
	tone("triangle", 1568, 0.01, 0.16, 0.04),
	tone("triangle", 2349, 0.05, 0.2, 0.03),
	tone("sine", 130, 0, 0.2, 0.18, 46),
];

export const CLOSE: Cue = [
	hiss(0, 0.12, 0.03, "bandpass", 900, 3800),
	tone("pulse12", 1300, 0, 0.06, 0.03, 2000),
];

export const GO: Cue = [
	...[64, 71, 76].map((note) => tone("pulse25", midi(note), 0, 0.3, 0.03)),
	hiss(0, 0.5, 0.05, "bandpass", 400, 5000),
];

export const HYPER: Cue = [
	hiss(0, 1.1, 0.07, "bandpass", 250, 7000),
	tone("sine", 90, 0, 0.5, 0.2, 40),
	...[64, 67, 71, 76, 79, 83, 88, 91].map((note, k) =>
		tone("pulse25", midi(note), 0.05 + k * 0.05, 0.12, 0.035),
	),
];

export const DROP_OUT: Cue = [
	hiss(0, 0.6, 0.05, "lowpass", 6000, 300),
	tone("triangle", 880, 0, 0.45, 0.05, 196),
];

export const ZONE: Cue = [
	...[71, 76, 79, 83].map((note, k) =>
		tone("pulse25", midi(note), k * 0.08, 0.12, 0.04),
	),
	...[76, 83, 88].map((note) => tone("triangle", midi(note), 0.34, 0.5, 0.035)),
	hiss(0, 0.4, 0.04, "highpass", 3000, 9000),
];
