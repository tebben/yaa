// A boombox: Yap walks clear of the window's sides and turns into one,
// bigger than itself, builds up with a rising synth and a snare roll that
// speeds up, shouts DROP IT!, holds its breath and drops the bass: a wobbling
// sub and a kick on every beat, the window shaking, the speakers pumping and
// Yap headbanging, then turns back.

import { NO_INPUT } from "../controller.ts";
import type { Draw, Form } from "../forms.ts";
import { between, lerp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import { box, capsule, ellipse, outline } from "../shapes.ts";
import { type Antic, type AnticHost, makeRoom, passed } from "./antic.ts";
import {
	asMusic,
	type Cue,
	type Hiss,
	hiss,
	midi,
	type Tone,
	tone,
} from "./cue.ts";

const SAID = {
	build: [
		"Turn it up!",
		"Wait for it...",
		"Your headphones can't save you.",
		"Neighbours? Never heard of them.",
		"Noise complaint? Open a ticket.",
		"This is my build step.",
	],
	drop: [
		"This slaps harder than your code review.",
		"Bass so deep it fixed a memory leak.",
		"The drop is better than your last release.",
		"Feel that? That's your fans giving up.",
		"Headbang if your tests are red!",
		"Louder than your pager.",
	],
};

const SPEAKERS: readonly Point[] = [
	[-9.5, -9],
	[9.5, -9],
];

// A speaker cone in its grille, pushed out by `bulge`, 0 at rest to 1 on a
// kick.
const cone = (draw: Draw, centre: Point, bulge: number) => {
	draw.poly("void", ellipse(centre, 5, 5), centre);
	const ring = 4.1 + bulge;
	draw.poly("metal", ellipse(centre, ring, ring), centre);
	const paper = 3.2 + bulge * 1.2;
	draw.poly("plastic", ellipse(centre, paper, paper), centre);
	const middle = 1.5 + bulge * 0.6;
	draw.poly("void", ellipse(centre, middle, middle), centre);
	const cap = 0.8 + bulge * 0.4;
	draw.poly("metal", ellipse(centre, cap, cap), centre);
};

// A tape reel, turned by `roll`.
const reel = (draw: Draw, hub: Point, roll: number) => {
	draw.poly("paper", ellipse(hub, 1.1, 1.1), hub);
	draw.rotated(hub, roll, () => {
		draw.poly(
			"void",
			capsule([hub[0] - 0.8, hub[1]], [hub[0] + 0.8, hub[1]], 0.25),
			hub,
		);
		draw.poly(
			"void",
			capsule([hub[0], hub[1] - 0.8], [hub[0], hub[1] + 0.8], 0.25),
			hub,
		);
	});
};

// A plastic boombox on two feet: a speaker either side, a tape deck between
// them whose reels turn by `roll`, a display the eyes look out of, a handle,
// buttons and an antenna whose tip glows in Yap's mood. Bigger than Yap, so
// the whole window hears it.
export const BOOMBOX: Form = {
	label: "Boombox",
	outline: outline(
		[
			[-14, -1],
			[14, -1],
			[15, -2.5],
			[15, -19.5],
			[13.5, -21],
			[-13.5, -21],
			[-15, -19.5],
			[-15, -2.5],
		],
		1,
	),
	face: {
		hollow: [0, -16.4, 5, 2],
		rim: true,
		eyes: [
			[-2, -16.6],
			[2, -16.6],
		],
	},
	feet: [],
	hand: [16, -12],
	mouth: [0, -14],
	extra(draw, pose) {
		draw.poly(
			"plastic",
			[
				[-13.4, -20.2],
				[13.4, -20.2],
				[14.2, -19.4],
				[14.2, -2.6],
				[13.4, -1.8],
				[-13.4, -1.8],
				[-14.2, -2.6],
				[-14.2, -19.4],
			],
			[0, -11],
		);
		draw.poly("band", box(-13.4, -3.2, 13.4, -2.4), [0, -3]);
		for (const x of [-11, 11])
			draw.poly("plastic", box(x - 2, -1.6, x + 2, 0), [x, -1]);
		for (const [k, x] of [-12.5, -10.5, -8.5].entries())
			draw.poly(
				k === 0 ? "red" : "metal",
				box(x - 0.8, -21.8, x + 0.8, -20.6),
				[x, -21],
			);
		draw.poly("metal", capsule([-10, -21], [-10, -25], 0.8), [-10, -21]);
		draw.poly("metal", capsule([10, -21], [10, -25], 0.8), [10, -21]);
		draw.poly("metal", capsule([-10, -25], [10, -25], 0.8), [0, -21]);
		draw.poly("metal", capsule([12.5, -21], [15.5, -30], 0.35), [12.5, -21]);
		draw.poly("tip", ellipse([15.5, -30], 0.8, 0.8), [12.5, -21]);
		draw.poly("void", box(-3.8, -12.2, 3.8, -4.2), [0, -8]);
		draw.poly("orange", box(-3.3, -11.6, 3.3, -4.8), [0, -8]);
		draw.poly("yellow", box(-3.3, -11.6, 3.3, -10.4), [0, -8]);
		draw.poly("void", box(-2.8, -9.6, 2.8, -6.6), [0, -8]);
		reel(draw, [-1.5, -8.1], pose.roll);
		reel(draw, [1.5, -8.1], pose.roll);
		for (const speaker of SPEAKERS) cone(draw, speaker, 0);
	},
};

// Half the boombox's width with its antenna, to keep it inside the window.
const HALF = 17;
const BUILD = 0.5;
const RISE = 2;
const SHOUT = BUILD + RISE;
// The held breath between DROP IT! and the drop.
const DROP = SHOUT + 0.45;
const BEAT = 60 / 140;
const BEATS = 12;
const STOP = DROP + BEATS * BEAT;
const END = STOP + 0.8;
// The beats it shouts on, and what, high over the boombox.
const SHOUT_BEATS: readonly number[] = [4, 8];
const SHOUTS = ["WUB WUB!", "BASS!", "BOOM!", "LOUDER!", "WOMP WOMP!"] as const;
const SHOUT_RISE = 40;

// The rise: a synth climbing three octaves in steps that swell, and a snare
// roll speeding up and getting louder, cut by a tape stopping under DROP IT!.
const buildUp = (): Cue => {
	const parts: (Tone | Hiss)[] = [];
	const steps = 8;
	const step = RISE / steps;
	for (let k = 0; k < steps; k++) {
		const from = midi(45 + (36 * k) / steps);
		const to = midi(45 + (36 * (k + 1)) / steps);
		const volume = lerp(0.03, 0.07, k / steps);
		parts.push(
			tone("pulse25", from, k * step, step, volume, to),
			tone("sine", from * 2, k * step, step, volume * 0.5, to * 2),
		);
	}
	for (let at = 0; at < RISE; ) {
		const q = at / RISE;
		parts.push(
			hiss(at, 0.07, lerp(0.03, 0.11, q), "bandpass", lerp(1500, 4000, q)),
			tone("triangle", lerp(200, 400, q), at, 0.05, lerp(0.03, 0.06, q)),
		);
		at += lerp(0.25, 0.035, q);
	}
	parts.push(tone("pulse25", 800, RISE, 0.35, 0.06, 60));
	return asMusic(parts);
};

// The bass note of each beat, and how many wubs it wobbles in.
const ROOTS: readonly number[] = [
	33, 33, 33, 33, 29, 29, 31, 31, 33, 33, 36, 28,
];
const WOBS: readonly number[] = [2, 2, 4, 2, 3, 3, 4, 4, 2, 2, 6, 8];

// The drop: a crash, then on each beat a kick and a sub with a wide vibrato
// under a growling bass that slides down on every wub, a snare on the back
// beats and hats between.
const bassDrop = (): Cue => {
	const parts: (Tone | Hiss)[] = [
		hiss(0, 1.2, 0.08, "highpass", 5000),
		hiss(0, 0.6, 0.14, "lowpass", 400, 60),
	];
	for (let beat = 0; beat < BEATS; beat++) {
		const at = beat * BEAT;
		const root = ROOTS[beat] ?? 33;
		const wobs = WOBS[beat] ?? 2;
		parts.push(
			tone("sine", 150, at, 0.2, 0.2, 42),
			hiss(at, 0.02, 0.05, "highpass", 4000),
			hiss(at + BEAT / 2, 0.04, 0.025, "highpass", 7500),
			tone("sine", midi(root), at, BEAT * 0.98, 0.12, undefined, 0.05),
		);
		if (beat % 2 === 1)
			parts.push(
				hiss(at, 0.16, 0.11, "bandpass", 1800),
				tone("triangle", 190, at, 0.08, 0.05, 140),
			);
		const wob = BEAT / wobs;
		for (let k = 0; k < wobs; k++) {
			const start = at + k * wob;
			parts.push(
				tone("pulse", midi(root + 12), start, wob * 0.95, 0.08, midi(root + 5)),
				tone(
					"pulse25",
					midi(root + 24),
					start,
					wob * 0.7,
					0.025,
					midi(root + 12),
				),
			);
		}
	}
	return asMusic(parts);
};

const BUILD_UP = buildUp();
const BASS_DROP = bassDrop();

export const boombox = (host: AnticHost): Antic => {
	const m = host.mover;
	let walked = 0;
	let t = 0;
	// How far the speakers are pushed out now.
	let bulge = 0;

	const shout = (text: string) => {
		const [x, y] = host.place([0, -26]);
		host.mess.shout(text, x, y - SHOUT_RISE);
	};

	return {
		update(dt) {
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, HALF, walked);
				if (walk !== undefined) return walk;
				host.disguise(BOOMBOX);
				host.feel("happy", DROP);
			}
			const before = t;
			t += dt;
			bulge = 0;
			host.lean = 0;
			if (passed(before, t, BUILD)) {
				host.say(SAID.build);
				host.cue(BUILD_UP);
			}
			if (t > BUILD && t < SHOUT) {
				// Trembling harder as it rises.
				const q = (t - BUILD) / RISE;
				host.roll += dt * (2 + 10 * q);
				host.shake = Math.max(host.shake, 1.5 * q);
				host.lean = m.facing * 0.03 * q * Math.sin(t * 50);
				bulge = 0.35 * q * Math.abs(Math.sin(t * 45));
			}
			if (passed(before, t, SHOUT)) {
				shout("DROP IT!");
				host.stretch(-0.2);
			}
			if (passed(before, t, DROP)) {
				host.feel("angry", STOP - DROP);
				host.flash = 0.4;
				host.cue(BASS_DROP);
			}
			if (t > DROP && t < STOP) {
				host.roll += dt * 8;
				const beats = (t - DROP) / BEAT;
				const beat = Math.floor(beats);
				const since = (beats - beat) * BEAT;
				bulge = Math.exp(-10 * since);
				// A nod forward on every beat.
				host.lean = m.facing * 0.16 * Math.cos(Math.PI * (beats - beat)) ** 2;
				if (beat !== Math.floor((before - DROP) / BEAT)) {
					host.shake = Math.max(host.shake, beat === 0 ? 7 : 3);
					host.stretch(0.14);
					for (const [sx, sy] of SPEAKERS) {
						const [x, y] = host.place([
							sx + between(host.random, -2, 2),
							sy - 6,
						]);
						host.mess.note(x, y, host.random);
					}
					host.particles.push(...dust(host.random, m.x, m.y, 3));
					if (beat === 0) shout("BWOOOM!");
					if (SHOUT_BEATS.includes(beat)) shout(oneOf(host.random, SHOUTS));
					if (beat === 2) host.say(SAID.drop);
				}
			}
			if (passed(before, t, STOP)) host.disguise(undefined);
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (bulge === 0 || t >= STOP) return;
			for (const speaker of SPEAKERS) cone(draw, speaker, bulge);
		},
		stop() {},
	};
};
