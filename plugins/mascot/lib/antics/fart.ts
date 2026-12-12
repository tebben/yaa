// A fart: Yap whistles and looks about innocently, leans, strains and lets
// a long wet one rip with a shake and a big shout, a green cloud rolling out
// behind it. Then it turns to you and fans the cloud your way, where it
// hangs over the window for seven to ten seconds. Sometimes a small one
// follows.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, ease, oneOf, type Point } from "../math.ts";
import { GAS } from "../palette.ts";
import { dust } from "../particles.ts";
import { box } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, midi, tone } from "./cue.ts";
import { drawParts, type Part } from "./items.ts";
import { SNICKER } from "./noises.ts";

const SAID = {
	after: [
		"Wasn't me.",
		"Smells like legacy code.",
		"Silent but deadly. Well. Not silent.",
		"Whoever smelt it dealt it.",
		"That one had a memory leak.",
		"Better out than in.",
		"Shipping it to production.",
		"I call that a hotfix.",
		"Pushed straight to main.",
	],
	fan: [
		"Here, have some.",
		"Sharing is caring.",
		"Breathe it in. That's culture.",
		"Pair programming, but smellier.",
		"Fresh air is overrated.",
		"Code smell? This is a code smell.",
		"Open a window. Oh wait.",
	],
	encore: [
		"Oops. Patch release.",
		"Hotfix for the hotfix.",
		"There's always a follow-up commit.",
		"Encore!",
		"Merge conflict.",
		"Okay, now I'm done.",
	],
};

// A raspberry of short buzzes whose pitch wobbles like a flapping cheek,
// over a low rumble and a wet gurgle, ending in a squeak.
const flutter = (
	count: number,
	gap: number,
	pitch: (k: number) => number,
	volume: number,
): Cue =>
	Array.from({ length: count }, (_, k) =>
		tone("pulse", pitch(k), k * gap, gap * 1.4, volume, pitch(k) * 0.85),
	);

const FART: Cue = [
	...flutter(
		34,
		0.04,
		(k) =>
			62 +
			26 * Math.sin(k * 0.9) +
			16 * Math.sin(k * 2.3) +
			Math.max(0, k - 26) * 14,
		0.17,
	),
	hiss(0, 1.4, 0.08, "lowpass", 700, 180),
	hiss(0.2, 1, 0.05, "bandpass", 300, 520),
	tone("pulse25", 260, 1.36, 0.18, 0.06, 540),
];

const PFT: Cue = [
	...flutter(7, 0.035, (k) => 150 + 40 * Math.sin(k * 1.7), 0.1),
	tone("pulse25", 320, 0.24, 0.1, 0.05, 600),
];

// Whistling a little tune, the picture of innocence.
const WHISTLE: Cue = [79, 83, 81, 78, 79].map((note, k) =>
	tone("sine", midi(note), k * 0.2, 0.17, 0.05, undefined, 0.02),
);

const STRAIN: Cue = [tone("pulse12", 110, 0, 0.8, 0.05, 150, 0.08)];

const WAFT: Cue = [hiss(0, 0.2, 0.04, "bandpass", 500, 1200)];

// A sheet of paper held up from the hand, to fan with.
const SHEET: readonly Part[] = [
	{ material: "paper", points: box(-0.5, -5.5, 0.5, -0.5) },
];

// Where it comes from, behind Yap low down, in form space.
const BEHIND: Point = [-5, -3];

const LOOKS = [0.35, 0.8, 1.2] as const;
const STRAIN_AT = 1.4;
const RIP = 2.4;
const GASSING = 1.4;
const WASNT_ME = 3.3;
const FAN = [4, 6.6] as const;
const SECOND = 7.4;
const SHOUT_RISE = 36;

export const fart = (host: AnticHost): Antic => {
	const m = host.mover;
	const second = host.random() < 0.5;
	const end = second ? 8.4 : 7;
	let t = 0;
	host.cue(WHISTLE);

	// Towards you: the pointer, or else the chat, or else the window's
	// middle.
	const victim = (): 1 | -1 => {
		const chat = host.world.chat;
		const x =
			host.pointer?.[0] ??
			(chat === undefined ? host.world.width / 2 : (chat.x1 + chat.x2) / 2);
		return x < m.x ? -1 : 1;
	};

	const shout = (texts: readonly string[]) => {
		const [x, y] = host.place([0, -16]);
		host.mess.shout(oneOf(host.random, texts), x, y - SHOUT_RISE);
	};

	// Small puffs straight out, and big clouds that roll out slowly, spread
	// and hang about for a while.
	const gas = (big: boolean) => {
		const [x, y] = host.place(BEHIND);
		const back = -m.facing;
		host.mess.puff(
			big
				? {
						x,
						y: y - between(host.random, 0, 6),
						vx: back * between(host.random, 6, 18),
						vy: -between(host.random, 1, 5),
						radius: 5,
						grow: between(host.random, 6, 10),
						thick: 0.3,
						life: between(host.random, 7, 10),
						tint: GAS,
					}
				: {
						x,
						y,
						vx: back * between(host.random, 20, 50),
						vy: -between(host.random, 2, 12),
						radius: 2,
						grow: between(host.random, 5, 9),
						thick: 0.55,
						life: between(host.random, 1.2, 2.2),
						tint: GAS,
					},
		);
	};

	const rip = () => {
		host.cue(FART);
		host.shake = Math.max(host.shake, 6);
		host.flash = Math.max(host.flash, 0.15);
		host.stretch(0.35);
		host.feel("happy", 3);
		shout(["PFFFRRT!", "BRAAAPP!", "PFRRRT!!!", "BRRRAPP!"]);
		const [x, y] = host.place(BEHIND);
		host.particles.push(...dust(host.random, x, m.y, 10));
		// Strong enough to blow litter about.
		host.mess.blow(x, y, m.facing > 0 ? -1 : 1, 50, 160);
		for (let k = 0; k < 4; k++) gas(true);
	};

	// The cloud drifts the way Yap fans it.
	const waft = (dt: number) => {
		const towards = m.facing * 30;
		for (const puff of host.mess.puffs) {
			if (puff.tint !== GAS) continue;
			puff.vx += (towards - puff.vx) * Math.min(1, dt * 1.5);
		}
	};

	const fanning = () => t > FAN[0] && t < FAN[1];

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			for (const look of LOOKS)
				if (crossed(look)) m.facing = m.facing > 0 ? -1 : 1;
			if (crossed(STRAIN_AT)) {
				host.cue(STRAIN);
				host.feel("angry", RIP - STRAIN_AT);
			}
			if (t > STRAIN_AT && t < RIP) {
				// Leaning in, red in the face, trembling.
				host.lean = 0.22 * m.facing * ease(clamp((t - STRAIN_AT) / 0.4, 0, 1));
				if (Math.floor(t / 0.12) !== Math.floor(before / 0.12))
					host.stretch(-0.05);
				host.shake = Math.max(host.shake, 0.6);
			}
			if (crossed(RIP)) rip();
			if (t > RIP && t < RIP + 0.4)
				host.lean = 0.22 * m.facing * (1 - (t - RIP) / 0.4);
			if (crossed(RIP + 0.4)) host.lean = 0;
			if (t > RIP && t < RIP + GASSING) {
				if (host.random() < dt * 20) gas(false);
				if (host.random() < dt * 4) gas(true);
			}
			if (crossed(WASNT_ME)) host.say(SAID.after);
			if (crossed(FAN[0])) {
				m.facing = victim();
				host.say(SAID.fan);
			}
			if (fanning()) {
				waft(dt);
				if (Math.floor(t / 0.4) !== Math.floor(before / 0.4)) host.cue(WAFT);
			}
			if (second && crossed(SECOND)) {
				host.cue(PFT);
				host.stretch(0.15);
				host.shake = Math.max(host.shake, 2);
				shout(["PFT!", "PFFT.", "PRRT?"]);
				gas(false);
				gas(true);
				host.say(SAID.encore);
			}
			if (crossed(end - 0.5)) host.cue(SNICKER);
			return t < end ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (!fanning()) return;
			const [hx, hy] = host.shape.hand;
			const hand: Point = [hx, hy - 2];
			drawParts(draw, SHEET, hand, Math.sin(t * 16) * 0.9);
		},
		stop() {},
	};
};
