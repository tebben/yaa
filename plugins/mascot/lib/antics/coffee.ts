// A coffee overdose: Yap downs three espressos, one after another, starts to
// vibrate and talk at speed, tears back and forth over the window at well
// over its pace, bonking a side now and then, then crashes: it stops dead,
// sways, and falls asleep on the spot.
import { brake, HALF_WIDTH, NO_INPUT } from "../controller.ts";
import { between, ease, lerp, oneOf, type Point } from "../math.ts";
import { drops, dust } from "../particles.ts";
import { box } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, later, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";
import { CLONK, GULP, TOSS } from "./noises.ts";

const SAID = {
	order: [
		"Espresso. Make it a double. No, triple.",
		"Coffee is a food group.",
		"I'll sleep when the build is green.",
		"Caffeine-driven development.",
		"Doctor said cut back. Doctor doesn't ship.",
		"Just one. Okay, three.",
		"Hot bean juice. Go.",
		"Fuel for your bugs.",
	],
	more: [
		"One more. For the standup.",
		"Is my eye twitching? Doesn't matter.",
		"Heart rate: yes.",
		"I can feel my pixels.",
		"Third one's for your tech debt.",
		"Barista said 'are you sure'. I'm sure.",
	],
	wired: [
		"I CAN SEE SOUNDS",
		"I CAN TASTE COLOURS!!",
		"WHO NEEDS SLEEP?! NOT ME! NOT EVER!",
		"I COULD REWRITE THIS IN RUST. TONIGHT.",
		"LET'S MICROSERVICE EVERYTHING!!",
		"I JUST READ YOUR WHOLE REPO. TWICE.",
		"IS IT LOUD IN HERE OR IS IT ME?!",
		"MY HEART IS IN 7/8 AND IT SLAPS!",
		"SHIP IT SHIP IT SHIP IT SHIP IT",
	],
	crash: [
		"...crash.",
		"Five more minutes.",
		"Wake me at deploy.",
		"The bean giveth. The bean taketh.",
		"Low battery.",
		"Need... another...",
		"zzz... merge conflict... zzz",
	],
};

// The espressos: when each comes out, how long until it is at the mouth and
// back down, and when the empty cup goes.
const CUPS = [0.3, 1, 1.7] as const;
const SIP = [0.2, 0.45] as const;
const EMPTY = 0.6;
// The jitters, the run and the crash.
const WIRED = 2.4;
const ZOOM = 3.9;
const ZOOM_END = 8.4;
const SWAY = 1.6;
// How fast it runs, as a pace of Yap's run; it turns where it can still
// stop short of the window's sides.
const PACE = 3.5;
const TURN = HALF_WIDTH + brake(PACE) + 8;
const SHOUTS = ["ZOOM!", "WHEEE!", "NYOOOM!", "GOTTA GO FAST!", "AAAAAA!"];
// How far the cup turns towards Yap to drink.
const TIPPED = 1.4;

const ESPRESSO = fixed([
	{ material: "paper", points: box(-1.3, -1.2, 1.3, 1.4) },
	{ material: "paper", points: box(1.3, -0.6, 2, 0.5) },
	{ material: "wood", points: box(-1.1, -1.3, 1.1, -0.7) },
]);

const EMPTY_CUP = fixed([
	{ material: "paper", points: box(-1.3, -1.2, 1.3, 1.4) },
	{ material: "paper", points: box(1.3, -0.6, 2, 0.5) },
]);

const SLURP: Cue = [
	hiss(0, 0.3, 0.07, "bandpass", 900, 2600),
	...later(0.3, GULP),
];

// The heart racing: a buzzing, wobbling whine.
const BUZZ: Cue = [
	tone("pulse12", 880, 0, 1.5, 0.035, 1250, 0.09),
	tone("pulse25", 110, 0, 1.5, 0.04, 140, 0.2),
];

const ZOOMING: Cue = [
	tone("pulse25", 240, 0, 0.45, 0.06, 1100),
	hiss(0, 0.4, 0.05, "bandpass", 600, 3200),
];

// The caffeine runs out all at once.
const POWER_DOWN: Cue = [
	tone("triangle", 720, 0, 1.1, 0.1, 55),
	tone("pulse25", 360, 0, 1.1, 0.04, 30),
];

export const coffee = (host: AnticHost): Antic => {
	const m = host.mover;
	m.facing = m.x < host.world.width / 2 ? 1 : -1;
	let t = 0;
	let direction: 1 | -1 = m.facing;
	// Whether this pass runs into the side rather than turning short of it.
	let reckless = false;
	// When it stopped dead, once it has.
	let crashed: number | undefined;
	host.say(SAID.order);
	host.feel("happy", WIRED);

	// The cup in hand, up to the mouth and tipped towards it to drink.
	const sip = () => {
		for (const cup of CUPS) {
			const k = t - cup;
			if (k < 0 || k > EMPTY) continue;
			if (k < SIP[0]) return ease(k / SIP[0]);
			if (k < SIP[1]) return 1;
			return 1 - ease((k - SIP[1]) / (EMPTY - SIP[1]));
		}
		return 0;
	};
	const cupAt = (k: number): Point => {
		const { hand, mouth } = host.shape;
		return [lerp(hand[0], mouth[0] + 2, k), lerp(hand[1], mouth[1], k)];
	};
	const holding = () => CUPS.some((cup) => t > cup && t < cup + EMPTY);

	const steam = () => {
		const [x, y] = host.place(cupAt(sip()));
		host.mess.puff({
			x: x + between(host.random, -1, 1),
			y: y - 2,
			vx: between(host.random, -3, 3),
			vy: -between(host.random, 10, 16),
			radius: 0.8,
			grow: 2.2,
			thick: 0.4,
			life: 0.8,
			tint: [240, 236, 228],
		});
	};

	const jitter = () => {
		host.lean = between(host.random, -0.12, 0.12);
		host.shake = Math.max(host.shake, 0.6);
		if (host.random() < 0.35) host.stretch(between(host.random, -0.1, 0.1));
	};

	const shout = () => {
		if (host.mess.shouts.length > 0) return;
		const [x, y] = host.place([0, -16]);
		host.mess.shout(oneOf(host.random, SHOUTS), x, y - 30);
	};

	// Into the side at full tilt: off it the other way, seeing stars.
	const bonk = () => {
		const [x, y] = host.place([direction * 6, -10]);
		host.mess.shout("BONK!", x, y - 24);
		host.cue(CLONK);
		host.shake = Math.max(host.shake, 5);
		host.stretch(0.3);
		host.particles.push(
			...drops(host.random, x, y, 6, {
				x: direction > 0 ? [-80, -20] : [20, 80],
				y: [-90, -20],
			}),
		);
		direction = direction > 0 ? -1 : 1;
		reckless = false;
	};

	const zoom = (before: number, dt: number) => {
		host.lean = -0.18 * direction;
		const ahead = direction > 0 ? host.world.width - m.x : m.x;
		if (reckless && ahead <= HALF_WIDTH + 1) bonk();
		else if (!reckless && ahead < TURN) {
			direction = direction > 0 ? -1 : 1;
			reckless = host.random() < 0.35;
		}
		if (m.grounded && host.random() < dt * 25)
			host.particles.push(...dust(host.random, m.x - direction * 4, m.y, 1));
		if (Math.floor(t / 1.1) !== Math.floor(before / 1.1)) {
			host.cue(ZOOMING);
			shout();
		}
		const hop = m.grounded && t < ZOOM_END - 0.6 && host.random() < dt * 0.8;
		return {
			input: { ...NO_INPUT, x: direction, jumpPressed: hop, jumpHeld: hop },
			pace: PACE,
		};
	};

	const crash = (since: number) => {
		host.lean = Math.sin(since * 5) * 0.22 * (1 - since / SWAY);
		if (since >= SWAY) {
			host.nap();
			return undefined;
		}
		return { input: NO_INPUT };
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			for (const cup of CUPS) {
				if (crossed(cup + SIP[0])) {
					host.cue(SLURP);
					host.stretch(0.08);
				}
				if (crossed(cup + EMPTY)) {
					host.mess.toss(
						EMPTY_CUP,
						host.place(cupAt(0)),
						-m.facing * between(host.random, 60, 110),
						-between(host.random, 120, 170),
						-m.facing * 12,
					);
					host.cue(TOSS);
				}
			}
			if (crossed(CUPS[2])) host.say(SAID.more);
			if (holding() && host.random() < dt * 8) steam();
			if (crossed(WIRED)) {
				host.say(SAID.wired);
				host.feel("working", ZOOM_END - WIRED);
				host.cue(BUZZ);
			}
			if (t > WIRED && t < ZOOM) {
				jitter();
				return { input: NO_INPUT };
			}
			if (t >= ZOOM && crashed === undefined) {
				if (crossed(ZOOM)) {
					direction = m.x < host.world.width / 2 ? 1 : -1;
					reckless = host.random() < 0.35;
				}
				// It stops on its feet, wherever it is.
				if (t < ZOOM_END || !m.grounded) return zoom(before, dt);
				crashed = t;
				m.vx = 0;
				host.lean = 0;
				host.say(SAID.crash);
				host.feel("dizzy", SWAY);
				host.cue(POWER_DOWN);
				host.stretch(0.25);
			}
			if (crashed !== undefined) return crash(t - crashed);
			return { input: NO_INPUT };
		},
		draw(draw) {
			if (!holding()) return;
			const k = sip();
			hold(draw, ESPRESSO, cupAt(k), -TIPPED * k);
		},
		stop() {
			if (!holding()) return;
			host.mess.toss(EMPTY_CUP, host.place(cupAt(sip())), 0, -40, 6);
		},
	};
};
