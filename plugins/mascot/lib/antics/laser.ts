// A laser pointer: Yap shines a red dot about the pointer as at a cat,
// circling it, zig-zagging, sitting just out of reach and darting off when
// the pointer moves, then lands it on the pointer: GOTCHA!
import { NO_INPUT } from "../controller.ts";
import { between, clamp, oneOf, type Point } from "../math.ts";
import type { Polygon } from "../raster.ts";
import { box, capsule, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";
import { SNICKER } from "./noises.ts";

const SAID = {
	start: [
		"Ooh, what's this?",
		"Chase it. CHASE IT.",
		"Here, kitty kitty.",
		"Red dot driven development.",
		"Look! A bug! Over there!",
		"Your cursor wants this. I can tell.",
		"Bet you can't click it.",
		"Enrichment time for the developer.",
	],
	tease: [
		"Too slow!",
		"Nope!",
		"Over here!",
		"Missed!",
		"Pathetic reflexes.",
		"Pounce! Come on!",
		"Wiggle your butt first.",
		"You click like you code.",
	],
	gotcha: [
		"Gotcha! Now get back to work.",
		"Caught you. Again.",
		"Your cursor is my toy.",
		"I win. As usual.",
		"Good kitty.",
		"That's the most you've moved all day.",
		"Lasered. Like your focus.",
	],
};

// How long the dot dances before it lands on the pointer, how long that
// takes, and how long Yap gloats.
const DANCE = [5.5, 7.5] as const;
const LAND = 0.35;
const GLOAT = 1.5;
// How long each move lasts, and how far from the pointer the dot goes.
const MOVE = [0.6, 1.2] as const;
const ORBIT = [12, 22] as const;
const AWAY = [50, 90] as const;
// How fast the dot follows where it is going, and the hand's shake.
const FOLLOW = 14;
const SHAKE = 0.4;
// The dot's size, and how far it keeps from the window's edges.
const DOT = 1.6;
const EDGE = 3;
// How far past Yap the dot must go before Yap turns to it.
const TURN = 6;

type Move = "circle" | "zigzag" | "dare";

// A pen with a lit tip at its front.
const PEN = fixed([
	{ material: "metal", points: box(-2.4, -0.5, 2.4, 0.5) },
	{ material: "plastic", points: box(-2.4, -0.6, -0.8, 0.6) },
	{ material: "tip", points: box(2.4, -0.4, 3, 0.4) },
]);
const PEN_TIP: Point = [3, 0];

const PEW: Cue = [tone("sine", 2600, 0, 0.12, 0.03, 1200)];

const ZAP: Cue = [
	tone("pulse25", 1800, 0, 0.3, 0.06, 240),
	tone("sine", 900, 0, 0.3, 0.05, 120),
];

export const laser = (host: AnticHost): Antic => {
	const m = host.mover;
	const dance = between(host.random, ...DANCE);
	let t = 0;
	let move: Move = "circle";
	let moveUntil = 0;
	// Where the dot dares you from, about the pointer, and where it fled to.
	let dare: Point = [0, 0];
	let fled: Point | undefined;
	let spin = host.random() < 0.5 ? 1 : -1;
	let orbit: number = ORBIT[0];
	const centre = (): Point =>
		host.pointer ?? [host.world.width / 2, host.world.floor / 2];
	const inside = ([x, y]: Point): Point => [
		clamp(x, EDGE, host.world.width - EDGE),
		clamp(y, EDGE, host.world.floor - EDGE),
	];
	let dot: Point = host.place(host.shape.hand);
	if (host.pointer !== undefined) m.facing = host.pointer[0] < m.x ? -1 : 1;
	host.say(SAID.start);
	host.feel("angry", dance + LAND + GLOAT);

	// Where the pen points, in form space, from the hand to the dot.
	const angle = () => {
		const [hx, hy] = host.place(host.shape.hand);
		return clamp(Math.atan2(dot[1] - hy, (dot[0] - hx) * m.facing), -1.4, 1);
	};
	const tip = () => {
		const a = angle();
		const [x, y] = host.shape.hand;
		return host.place([
			x + PEN_TIP[0] * Math.cos(a),
			y + PEN_TIP[0] * Math.sin(a),
		]);
	};

	const nextMove = () => {
		move = oneOf<Move>(host.random, ["circle", "zigzag", "dare"]);
		moveUntil = t + between(host.random, ...MOVE);
		spin = -spin;
		orbit = between(host.random, ...ORBIT);
		const a = between(host.random, 0, Math.PI * 2);
		const r = between(host.random, 18, 32);
		dare = [Math.cos(a) * r, Math.sin(a) * r];
		fled = undefined;
	};

	// The pointer moved, near the dot: it is off, far away, out of reach.
	const flee = ([cx, cy]: Point) => {
		const a = between(host.random, 0, Math.PI * 2);
		const r = between(host.random, ...AWAY);
		fled = inside([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
		moveUntil = t + between(host.random, ...MOVE);
		host.cue(PEW);
		if (host.random() < 0.5) host.say(SAID.tease);
	};

	const goal = (): Point => {
		const [cx, cy] = centre();
		if (fled !== undefined) return fled;
		switch (move) {
			case "circle": {
				const a = t * 7 * spin;
				return [cx + Math.cos(a) * orbit, cy + Math.sin(a) * orbit * 0.7];
			}
			case "zigzag": {
				const k = (t * 2.5) % 2;
				const across = (k < 1 ? k : 2 - k) * 2 - 1;
				return [cx + across * 34 * spin, cy + (Math.floor(t * 10) % 2) * 8 - 4];
			}
			case "dare":
				return [
					cx + dare[0] + Math.sin(t * 13) * 1.5,
					cy + dare[1] + Math.cos(t * 9) * 1,
				];
		}
	};

	const follow = (to: Point, dt: number) => {
		const k = Math.min(1, dt * FOLLOW);
		dot = inside([
			dot[0] + (to[0] - dot[0]) * k + between(host.random, -SHAKE, SHAKE),
			dot[1] + (to[1] - dot[1]) * k + between(host.random, -SHAKE, SHAKE),
		]);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			if (t < dance) {
				if (t > moveUntil) nextMove();
				const near = Math.hypot(dot[0] - centre()[0], dot[1] - centre()[1]);
				if (host.pointerStill < 0.05 && near < 30 && fled === undefined)
					flee(centre());
				follow(goal(), dt);
			} else if (t < dance + LAND) follow(centre(), dt);
			else dot = inside(centre());
			if (passed(before, t, dance + LAND)) {
				const [x, y] = dot;
				host.mess.shout("GOTCHA!", x, y - 14);
				host.cue(ZAP);
				host.cue(SNICKER);
				host.shake = Math.max(host.shake, 3);
				host.stretch(0.2);
				host.say(SAID.gotcha);
			}
			// Yap faces the dot, but does not flip about when it is overhead.
			if ((dot[0] - m.x) * m.facing < -TURN) m.facing = m.facing > 0 ? -1 : 1;
			return t < dance + LAND + GLOAT ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			hold(draw, PEN, host.shape.hand, angle());
		},
		scenery(): Polygon[] {
			return [
				{ material: "red", points: capsule(tip(), dot, 0.45) },
				{ material: "tip", points: ellipse(dot, DOT, DOT) },
			];
		},
		stop() {
			host.mess.toss(PEN, host.place(host.shape.hand), 0, -40, 6);
		},
	};
};
