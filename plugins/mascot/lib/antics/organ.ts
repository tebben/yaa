// A Dutch street organ: Yap walks clear of the window's side and turns into
// one, bigger than itself, cranks it and plays a fast waltz for a few
// seconds, bobbing on the beat with notes rising from its pipes and big
// shouts over it, then turns back.
import { NO_INPUT } from "../controller.ts";
import { between, oneOf } from "../math.ts";
import { type Antic, type AnticHost, makeRoom, passed } from "./antic.ts";
import { asMusic, type Cue, midi, type Tone, tone } from "./cue.ts";
import { STREET_ORGAN } from "./guises.ts";

const SAID = [
	"Music time!",
	"Sing along!",
	"Everybody dance!",
	"Request taken: the same song again.",
	"Lo-fi beats to debug to.",
	"Encore? You don't get a choice.",
	"This one's a banger.",
	"Earworm deployed.",
];

// Half the organ's width with its crank, to keep it inside the window.
const HALF = 16;
const PLAY = 0.5;
// The waltz's length and its beat.
const BEATS = 24;
const BEAT = 60 / 216;
const STOP = PLAY + BEATS * BEAT;
const END = STOP + 0.9;
// The beats it shouts on, which a slide whistle toots on, how far over the
// organ, and what.
const TOOTS: readonly number[] = [3, 11, 19];
const SHOUT_RISE = 40;
const SHOUTS = [
	"OOM-PA-PA!",
	"TOOT TOOT!",
	"LA LA LAAA!",
	"ONE MORE TIME!",
	"DANCE!",
] as const;

// The waltz in F, a bar of three beats a chord, and its tune as [beat, MIDI
// note, beats].
const CHORDS: readonly (readonly number[])[] = [
	[53, 57, 60],
	[53, 57, 60],
	[48, 52, 55, 58],
	[48, 52, 55, 58],
	[48, 52, 55, 58],
	[48, 52, 55, 58],
	[53, 57, 60],
	[53, 57, 60],
];
// How sharp the shrill double is: about a third of a semitone.
const SHARP = 2 ** (0.3 / 12);
const TUNE: readonly (readonly [number, number, number])[] = [
	[0, 69, 1],
	[1, 72, 1],
	[2, 77, 1],
	[3, 76, 1],
	[4, 77, 1],
	[5, 81, 1],
	[6, 79, 2],
	[8, 76, 1],
	[9, 72, 3],
	[12, 70, 1],
	[13, 72, 1],
	[14, 76, 1],
	[15, 79, 1],
	[16, 77, 1],
	[17, 76, 1],
	[18, 77, 2],
	[20, 72, 1],
	[21, 77, 3],
];

// Oom on the bar's first beat, pa-pa on the others, a slide whistle tooting
// up with each shout, and the tune over it in two octaves with a little
// vibrato, as pipes do. The tune wobbles, and a shrill double an octave up
// is a little sharp, as an old organ's pipes are.
const waltz = (): Cue => {
	const parts: Tone[] = [];
	for (let beat = 0; beat < BEATS; beat++) {
		const at = beat * BEAT;
		const chord = CHORDS[Math.floor(beat / 3)] ?? [];
		const root = chord[0] ?? 53;
		if (beat % 3 === 0) {
			parts.push(tone("triangle", midi(root - 12), at, BEAT * 0.9, 0.2));
			continue;
		}
		for (const note of chord)
			parts.push(tone("pulse12", midi(note + 12), at, BEAT * 0.45, 0.034));
	}
	for (const beat of TOOTS)
		parts.push(tone("sine", midi(79), beat * BEAT, 0.24, 0.06, midi(93)));
	for (const [beat, note, beats] of TUNE) {
		const at = beat * BEAT;
		const length = beats * BEAT * 0.92;
		parts.push(
			tone("pulse25", midi(note), at, length, 0.08, undefined, 0.03),
			tone(
				"pulse12",
				midi(note + 12) * SHARP,
				at,
				length,
				0.03,
				undefined,
				0.02,
			),
			tone("triangle", midi(note - 12), at, length, 0.06),
			tone("triangle", midi(note + 24), at, 0.12, 0.02),
		);
	}
	return asMusic(parts);
};

const WALTZ = waltz();

export const organ = (host: AnticHost): Antic => {
	let walked = 0;
	let t = 0;

	return {
		update(dt) {
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, HALF, walked);
				if (walk !== undefined) return walk;
				host.disguise(STREET_ORGAN);
				host.feel("happy", END);
			}
			const before = t;
			t += dt;
			if (passed(before, t, PLAY)) {
				host.say(SAID);
				host.cue(WALTZ);
			}
			if (t > PLAY && t < STOP) {
				host.roll += dt * 7;
				const beat = Math.floor((t - PLAY) / BEAT);
				if (beat !== Math.floor((before - PLAY) / BEAT)) {
					// Oom on the bar, pa-pa after.
					host.stretch(beat % 3 === 0 ? 0.07 : 0.03);
					const [x, y] = host.place([between(host.random, -9, 9), -20]);
					if (beat % 2 === 0) host.mess.note(x, y, host.random);
					if (TOOTS.includes(beat)) {
						// High over the organ, clear of what Yap says.
						const [sx, sy] = host.place([0, -34]);
						host.mess.shout(oneOf(host.random, SHOUTS), sx, sy - SHOUT_RISE);
					}
				}
			}
			if (passed(before, t, STOP)) host.disguise(undefined);
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw() {},
		stop() {},
	};
};
