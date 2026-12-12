// Hoops: Yap tears an icon off the page, dribbles it, crossing it over from
// side to side, hangs a hoop off the corner of a panel, or off the window's
// side, and takes a jump shot at it. SWISH: it drops through the net and Yap
// dances. CLANK: it bounces off the rim and Yap turns on you for moving the
// hoop. The icon lies a moment, then glides home.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, lerp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { capsule } from "../shapes.ts";
import type { World } from "../world.ts";
import {
	type Antic,
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, later, midi, tone } from "./cue.ts";
import { RIP, TOSS } from "./noises.ts";
import { crownOf, reachFor, snatch } from "./snatch.ts";
import {
	type Flight,
	fling,
	fly,
	HANG,
	letGo,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	taunt: [
		"Ball is life.",
		"Check ball. Oh wait, it's your icon.",
		"Ankles: broken.",
		"You can't guard me. You can't even guard main.",
		"Crossover! Your eyes can't keep up.",
		"Watch and learn, rookie.",
		"This icon was wasted on your UI anyway.",
		"Clear the lane!",
	],
	swish: [
		"Nothing but net.",
		"BUCKETS!",
		"Too easy. Like your test suite.",
		"And the crowd goes wild!",
		"Ten for ten. Unlike your deploys.",
		"Put that on my highlight reel.",
		"Call me Air Yap.",
		"Cash me outside.",
	],
	blame: [
		"You moved the hoop.",
		"The rim's crooked. Your fault.",
		"That was a pass, actually.",
		"Your CSS is off by a pixel. Unplayable.",
		"Who keeps resizing the window?!",
		"The pointer was in my eyes.",
		"Foul! You breathed.",
		"Rigged. Totally rigged.",
	],
};

// The widest thing that makes a ball.
const ICON = 10;
// A dribble, hand to floor and back, and how many before the shot; every
// second one crosses over.
const BOUNCE = 0.4;
const BOUNCES = 4;
// The crouch before the jump shot, and how long Yap rises before it lets go.
const AIM = 0.4;
const RISE = 0.18;
// How long the ball may bounce about after, and lies before it goes home.
const LOOSE = 3;
const LIE = 1.2;
// The dance after a swish: a step each way, hopping, three times.
const DANCE_STEP = 0.35;
const DANCE_STEPS = 6;
// The tantrum after a miss: a stomp each.
const STOMPS: readonly number[] = [0.7, 1.1, 1.5];
// Half the rim's width.
const RIM = 4;

// A dribble's thump, which the ball makes on landing too.
const THUMP: Cue = [
	tone("sine", 130, 0, 0.1, 0.18, 70),
	hiss(0, 0.05, 0.05, "lowpass", 700),
];

const SWISH: Cue = [hiss(0, 0.35, 0.12, "highpass", 2500, 6000)];

// A crowd going wild, and a little fanfare.
const CHEER: Cue = [
	hiss(0, 1.6, 0.12, "bandpass", 900, 1500),
	hiss(0.1, 1.3, 0.06, "bandpass", 2400, 3000),
	...[72, 76, 79, 84].map((note, k) =>
		tone("pulse25", midi(note), 0.1 + k * 0.1, k === 3 ? 0.4 : 0.1, 0.06),
	),
];

const CLANK: Cue = [
	tone("triangle", 620, 0, 0.6, 0.16, 600, 0.015),
	tone("pulse25", 1460, 0, 0.18, 0.06),
	hiss(0, 0.08, 0.08, "bandpass", 3000),
];

// Wah, wah, wah, waaah.
const SAD_TROMBONE: Cue = [67, 66, 65, 64].map((note, k) =>
	tone(
		"pulse",
		midi(note),
		k * 0.32,
		k === 3 ? 0.9 : 0.28,
		0.07,
		undefined,
		k === 3 ? 0.03 : undefined,
	),
);

const STOMP: Cue = [tone("sine", 90, 0, 0.12, 0.16, 50)];

// A hoop off the end of a panel's top, or the window's side, at `anchor`,
// sticking out towards `out`.
type Hoop = { anchor: number; out: 1 | -1; y: number };

const rimOf = (hoop: Hoop) => hoop.anchor + hoop.out * (RIM + 1);

// The hoops Yap can shoot at from `at`: the ends of panels well above it and
// not too far, or else one on the window's far side.
const hoopsFrom = (world: World, [x, y]: Point): Hoop[] => {
	const ends = world.platforms
		.flatMap((panel): Hoop[] => [
			{ anchor: panel.x1, out: -1, y: panel.y },
			{ anchor: panel.x2, out: 1, y: panel.y },
		])
		.filter((hoop) => {
			const rim = rimOf(hoop);
			const across = Math.abs(rim - x);
			return (
				rim > RIM + 2 &&
				rim < world.width - RIM - 2 &&
				hoop.y > 24 &&
				hoop.y < y - 30 &&
				across > 30 &&
				across < 260
			);
		});
	if (ends.length > 0) return ends;
	const left = x > world.width / 2;
	return [
		{
			anchor: left ? 0 : world.width,
			out: left ? 1 : -1,
			y: Math.max(24, y - 70),
		},
	];
};

// The ball's flight from `from` to `to` at the rim, rising `arc` over the
// straight line, towards `toward`.
type Shot = {
	from: Point;
	to: Point;
	time: number;
	arc: number;
	toward: 1 | -1;
};

type Phase =
	| { kind: "snatch" }
	| { kind: "dribble"; hoop: Hoop }
	| { kind: "aim"; hoop: Hoop }
	| { kind: "shot"; hoop: Hoop; shot: Shot }
	| {
			kind: "loose";
			hoop: Hoop;
			flight: Flight;
			lying: number;
			// Seconds since the ball went through the net, which sways.
			net: number | undefined;
	  };

export const hoops: AnticStart = (host, grips) => {
	const grip = reachFor(host, onScreen(grips, host.world, ICON), HANG);
	return grip === undefined ? undefined : play(host, grip);
};

const play = (host: AnticHost, grip: Grip): Antic => {
	const m = host.mover;
	const half = (grip.y2 - grip.y1) / 2;
	const swish = host.random() < 0.5;
	let phase: Phase = { kind: "snatch" };
	let t = 0;
	let putBack = false;

	// Where the ball leaves the hand in a dribble, on Yap's front or back.
	const hand = (side: 1 | -1): Point => {
		const [hx, hy] = host.shape.hand;
		return host.place([side * (hx + 1.5), hy - 5]);
	};
	const overhead = () => host.place([1, crownOf(host) - half - 1]);
	const toward = (hoop: Hoop) => (rimOf(hoop) < m.x ? -1 : 1);

	const tear = snatch(host, grip, { below: HANG, tug: 0.5, rip: RIP }, () =>
		showAt(grip, hand(1), 0),
	);

	const aim = (hoop: Hoop): Shot => {
		const from = overhead();
		const way = toward(hoop);
		const rim = rimOf(hoop);
		const to: Point = [swish ? rim : rim - way * RIM, hoop.y - half];
		return {
			from,
			to,
			time: clamp(Math.hypot(to[0] - from[0], to[1] - from[1]) / 210, 0.6, 1.1),
			// High, but under the window's top.
			arc: Math.max(
				8,
				Math.min(
					40 + Math.abs(to[0] - from[0]) * 0.2,
					Math.min(from[1], to[1]) - half - 6,
				),
			),
			toward: way,
		};
	};

	// The ball at the rim: through the net, or off the rim.
	const score = (hoop: Hoop, shot: Shot): Phase => {
		const rim = rimOf(hoop);
		const shoutY = Math.max(4, hoop.y - 26);
		if (swish) {
			host.cue(SWISH);
			host.cue(later(0.2, CHEER));
			host.mess.shout("SWISH!", rim, shoutY);
			host.feel("happy", 3);
			host.say(SAID.swish);
			return {
				kind: "loose",
				hoop,
				flight: fling(grip, [rim, hoop.y + half], shot.toward * 8, 60, 0),
				lying: 0,
				net: 0,
			};
		}
		host.cue(CLANK);
		host.cue(later(0.5, SAD_TROMBONE));
		host.mess.shout("CLANK!", rim, shoutY);
		host.shake = Math.max(host.shake, 2);
		const pointer = host.pointer;
		if (pointer !== undefined) m.facing = pointer[0] < m.x ? -1 : 1;
		host.feel("angry", 3);
		host.say(SAID.blame);
		return {
			kind: "loose",
			hoop,
			flight: fling(
				grip,
				shot.to,
				-shot.toward * between(host.random, 50, 90),
				-between(host.random, 110, 160),
				-shot.toward * 10,
			),
			lying: 0,
			net: undefined,
		};
	};

	const dribble = (hoop: Hoop, before: number): Step => {
		const n = Math.floor(t / BOUNCE);
		if (n >= BOUNCES) {
			phase = { kind: "aim", hoop };
			t = 0;
			m.facing = toward(hoop);
			host.stretch(-0.25);
			return { input: NO_INPUT };
		}
		// A crossover ends in the other hand, which is then the front one.
		const was = Math.floor(before / BOUNCE);
		if (n !== was && was % 2 === 1) m.facing = m.facing === 1 ? -1 : 1;
		const k = t / BOUNCE - n;
		const from = hand(1);
		const x = n % 2 === 1 ? lerp(from[0], hand(-1)[0], k) : from[0];
		showAt(grip, [x, lerp(from[1], m.y - half, Math.sin(Math.PI * k))], 0);
		if (passed(before, t, (n + 0.5) * BOUNCE)) host.cue(THUMP);
		return { input: NO_INPUT };
	};

	// A jump shot: a crouch, the jump, and the ball let go on the way up.
	const shoot = (hoop: Hoop, before: number): Step => {
		showAt(grip, overhead(), 0);
		if (t < AIM) return { input: NO_INPUT };
		if (t < AIM + RISE)
			return {
				input: {
					...NO_INPUT,
					jumpPressed: passed(before, t, AIM),
					jumpHeld: true,
				},
			};
		host.cue(TOSS);
		phase = { kind: "shot", hoop, shot: aim(hoop) };
		t = 0;
		return { input: NO_INPUT };
	};

	const flying = (hoop: Hoop, shot: Shot): Step => {
		const k = Math.min(1, t / shot.time);
		const { from, to, arc } = shot;
		showAt(
			grip,
			[
				lerp(from[0], to[0], k),
				lerp(from[1], to[1], k) - Math.sin(Math.PI * k) * arc,
			],
			-shot.toward * 8 * t,
		);
		if (k >= 1) {
			phase = score(hoop, shot);
			t = 0;
		}
		return { input: NO_INPUT };
	};

	// A step each way, hopping on every other.
	const dance = (before: number): Step => {
		const n = Math.floor(t / DANCE_STEP);
		if (n >= DANCE_STEPS) return { input: NO_INPUT };
		const hop = n % 2 === 0 && Math.floor(before / DANCE_STEP) !== n;
		return {
			input: {
				...NO_INPUT,
				x: n % 2 === 0 ? 1 : -1,
				jumpPressed: hop,
				jumpHeld: hop,
			},
			pace: 0.5,
		};
	};

	const sulk = (before: number): Step => {
		if (STOMPS.some((at) => passed(before, t, at))) {
			host.cue(STOMP);
			host.stretch(-0.2);
			host.shake = Math.max(host.shake, 1.5);
			host.particles.push(...dust(host.random, m.x, m.y, 4));
		}
		return { input: NO_INPUT };
	};

	const loose = (
		state: Extract<Phase, { kind: "loose" }>,
		dt: number,
		before: number,
	): Step | undefined => {
		if (state.net !== undefined) state.net += dt;
		if (fly(state.flight, dt, host.world)) host.cue(THUMP);
		if (state.flight.lying) state.lying += dt;
		if (state.lying >= LIE || t >= LOOSE + LIE) {
			grip.putBack();
			putBack = true;
			return undefined;
		}
		return swish ? dance(before) : sulk(before);
	};

	// The rim, and its net, swaying after a swish.
	const scenery = (): Polygon[] => {
		if (phase.kind === "snatch") return [];
		const x = rimOf(phase.hoop);
		const { y } = phase.hoop;
		const net = phase.kind === "loose" ? phase.net : undefined;
		const sway =
			net === undefined ? 0 : Math.sin(net * 22) * Math.exp(-net * 4) * 1.5;
		const strands = [-RIM, 0, RIM].map(
			(dx): Polygon => ({
				material: "paper",
				points: capsule([x + dx, y + 0.8], [x + dx * 0.5 + sway, y + 6], 0.45),
			}),
		);
		return [
			...strands,
			{
				material: "paper",
				points: capsule([x - 2 + sway, y + 6], [x + 2 + sway, y + 6], 0.45),
			},
			{ material: "orange", points: capsule([x - RIM, y], [x + RIM, y], 0.7) },
		];
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			switch (phase.kind) {
				case "snatch": {
					const step = tear(dt);
					if (step !== undefined) return step;
					const hoop = oneOf(host.random, hoopsFrom(host.world, [m.x, m.y]));
					m.facing = toward(hoop);
					host.say(SAID.taunt);
					phase = { kind: "dribble", hoop };
					t = 0;
					return { input: NO_INPUT };
				}
				case "dribble":
					return dribble(phase.hoop, before);
				case "aim":
					return shoot(phase.hoop, before);
				case "shot":
					return flying(phase.hoop, phase.shot);
				case "loose":
					return loose(phase, dt, before);
			}
		},
		draw() {},
		scenery,
		stop() {
			if (!putBack) grip.putBack();
			putBack = true;
			letGo(host);
		},
	};
};
