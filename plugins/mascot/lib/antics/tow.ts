// A tow truck: Yap turns into one, its beacon flashing, backs up to an icon
// or a label with the reversing alarm going, lowers its hook, lifts the thing
// and drags it across the window behind it, scraping and sparking, then
// drops it, leaves a parking ticket where it lies and turns back. The thing
// glides back to its place after.
import { NO_INPUT } from "../controller.ts";
import type { Form } from "../forms.ts";
import { between, clamp, ease, lerp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box, capsule, ellipse, outline } from "../shapes.ts";
import type { World } from "../world.ts";
import {
	type Antic,
	type AnticHost,
	type AnticStart,
	type Grip,
	makeRoom,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { WHEEL, wheel } from "./guises.ts";
import { fixed } from "./items.ts";
import { CLINK, VROOM } from "./noises.ts";
import { byDistance, letGo, middleOf, onScreen } from "./toys.ts";

const SAID = {
	start: [
		"This icon is illegally parked.",
		"You park it, I take it.",
		"That spot is reserved. For me.",
		"Reversing is my love language.",
		"Nobody move. Especially you.",
		"Booked for loitering in the UI.",
	],
	towed: [
		"Parked in a fire lane.",
		"Pay the fine at the impound lot.",
		"Impound fee: 50 tokens. Cash.",
		"Should've read the sign.",
		"Tow first, ask never.",
		"Your label's in my lot now.",
		"Parked in a fire lane. Again.",
	],
};

// Where the hook hangs from: the pulley at the boom's end, behind the bed.
const TIP: Point = [-16.5, -19.2];

// A tow truck facing +x: the cab is Yap, its eyes looking out of the
// windscreen, a beacon on the roof glows in Yap's mood, and an orange boom
// rises over the bed at the back.
const TOW_TRUCK: Form = {
	label: "Tow truck",
	outline: outline(
		[
			[0, -4],
			[16.5, -4],
			[17, -4.5],
			[17, -9],
			[14, -10.5],
			[12.5, -17],
			[3, -17],
			[2, -10],
			[-17, -10],
			[-17.5, -9.5],
			[-17.5, -4.5],
			[-17, -4],
		],
		1,
	),
	face: {
		hollow: [8, -13, 0, 0],
		rim: false,
		eyes: [
			[6, -13.2],
			[10, -13.2],
		],
	},
	feet: [],
	hand: [-17, -8],
	mouth: [15, -8],
	extra(draw, pose) {
		draw.poly("metal", capsule([2.5, -10], [2.5, -19.5], 0.55), [2.5, -12]);
		draw.poly("metal", box(-17.5, -10, 2, -6.5), [-8, -8]);
		draw.poly("orange", box(-17.5, -6.5, 17, -4), [0, -5]);
		draw.poly(
			"void",
			[
				[4, -15.5],
				[11.2, -15.5],
				[12.6, -11],
				[4, -11],
			],
			[8, -13],
		);
		draw.poly("metal", box(16, -7, 18.5, -4.5), [17, -6]);
		draw.poly("yellow", ellipse([17, -8.6], 1, 0.8), [17, -8]);
		draw.poly("plastic", box(7, -18.2, 10, -17), [8, -17]);
		draw.poly("tip", ellipse([8.5, -19], 1.4, 1.1), [8, -17]);
		draw.poly("metal", capsule([-8, -10], [-11.5, -15.5], 0.6), [-8, -10]);
		draw.poly("orange", capsule([-3, -10], TIP, 1.1), [-8, -10]);
		draw.poly("metal", ellipse(TIP, 1.4, 1.4), TIP);
		draw.poly("void", ellipse(TIP, 0.5, 0.5), TIP);
		wheel(draw, [-10, -WHEEL], pose.roll);
		wheel(draw, [10, -WHEEL], pose.roll);
	},
};

const TICKET = fixed([
	{ material: "paper", points: box(-2, -1.5, 2, 1.5) },
	{ material: "red", points: box(-2, -1.5, 2, -0.5) },
]);

// Half the truck with its bumper, to keep it inside the window and on what
// it stands on.
const HALF = 19;
// How far the grip may be from Yap, how far behind the pulley the rear is,
// and how far the truck pulls forward to back up to it.
const REACH = 150;
const BEHIND = -TIP[0];
const PULL = 30;
const SPEED = 60;
const APPROACH = 2.6;
const HOOK = 0.6;
const LIFT = 0.9;
const TOW = 2.6;
const TOW_SPEED = 85;
const LIE = 1.2;
const LEAVE = 0.6;
// How far the towed thing tilts, its far end dragging.
const TILT = 0.25;
const BEEP_EVERY = 0.45;

const BEEP: Cue = [tone("pulse25", 1046, 0, 0.3, 0.07)];
const CLANK: Cue = [
	tone("triangle", 620, 0, 0.12, 0.08),
	tone("triangle", 930, 0.05, 0.1, 0.05),
	hiss(0, 0.08, 0.06, "bandpass", 3000),
];
const WINCH: Cue = [
	tone("pulse12", 70, 0, LIFT, 0.06, 140),
	hiss(0, LIFT, 0.03, "bandpass", 900, 1600),
];
const SCRAPE: Cue = [
	hiss(0, TOW, 0.06, "bandpass", 3400, 2600),
	hiss(0, TOW, 0.025, "highpass", 6000),
];
const HONK: Cue = [
	tone("pulse", 330, 0, 0.35, 0.08),
	tone("pulse", 415, 0, 0.35, 0.06),
	tone("pulse", 330, 0.45, 0.5, 0.08),
	tone("pulse", 415, 0.45, 0.5, 0.06),
];

// Where along x Yap can drive on what it stands on: the floor, or a panel.
const spanUnder = (world: World, x: number, y: number) => {
	const panel = world.platforms.find(
		(platform) => platform.y === y && x > platform.x1 && x < platform.x2,
	);
	return panel === undefined || y >= world.floor
		? { x1: 0, x2: world.width }
		: { x1: Math.max(0, panel.x1), x2: Math.min(world.width, panel.x2) };
};

export const tow: AnticStart = (host, grips) => {
	const m = host.mover;
	const span = spanUnder(host.world, m.x, m.y);
	const towable = onScreen(grips, host.world, 80).filter((grip) => {
		const [x] = middleOf(grip);
		return (
			grip.y2 < m.y - 12 &&
			Math.abs(x - m.x) < REACH &&
			x > span.x1 + 4 &&
			x < span.x2 - 4
		);
	});
	const near = byDistance(towable, [m.x, m.y]).slice(0, 4);
	return near.length === 0
		? undefined
		: towTruck(host, oneOf(host.random, near));
};

type Phase =
	| { kind: "room"; t: number }
	| { kind: "approach"; t: number; stops: number[] }
	| { kind: "hook"; t: number }
	| { kind: "lift"; t: number }
	| { kind: "tow"; t: number; speed: number }
	| { kind: "lie"; t: number }
	| { kind: "leave"; t: number };

const towTruck = (host: AnticHost, grip: Grip): Antic => {
	const m = host.mover;
	const [cx, cy] = middleOf(grip);
	const w = grip.x2 - grip.x1;
	const h = grip.y2 - grip.y1;
	let phase: Phase = { kind: "room", t: 0 };
	let span = { x1: 0, x2: host.world.width };
	// The thing from its place, as last shown.
	const shown = { dx: 0, dy: 0, angle: 0 };
	let moved = false;
	let beeped = 0;
	let shouted = false;
	let truck = false;
	let clock = 0;

	const show = (dx: number, dy: number, angle: number) => {
		shown.dx = dx;
		shown.dy = dy;
		shown.angle = angle;
		moved = true;
		grip.move(dx, dy, angle);
	};

	const putBack = () => {
		if (moved) grip.putBack();
		moved = false;
	};

	// The thing hung behind the pulley, tilted with its far end on the
	// ground, as from its place.
	const hung = () => {
		const [tx] = host.place(TIP);
		const angle = -TILT * m.facing;
		const c = Math.cos(angle);
		const s = Math.abs(Math.sin(angle));
		const x = tx - m.facing * ((w / 2) * c + 2);
		const y = m.y - (h / 2) * c - (w / 2) * s;
		return { dx: x - cx, dy: y - cy, angle };
	};

	// Where the chain holds the thing: the top of its near end.
	const held = (): Point => {
		const c = Math.cos(shown.angle);
		const s = Math.sin(shown.angle);
		const lx = (m.facing * w) / 2;
		const ly = -h / 2;
		return [cx + shown.dx + lx * c - ly * s, cy + shown.dy + lx * s + ly * c];
	};

	const chain = (from: Point, to: Point): Polygon[] => {
		const links = Math.max(
			1,
			Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 2),
		);
		return Array.from({ length: links + 1 }, (_, k) => {
			const x = Math.round(lerp(from[0], to[0], k / links));
			const y = Math.round(lerp(from[1], to[1], k / links));
			const r = k % 2 === 0 ? 1 : 0.5;
			return { material: "metal", points: box(x - r, y - r, x + r, y + r) };
		});
	};

	const hook = ([x, y]: Point): Polygon[] => [
		{ material: "metal", points: box(x - 0.5, y, x + 0.5, y + 3) },
		{ material: "metal", points: box(x - 1.5, y + 2, x + 0.5, y + 3) },
		{ material: "metal", points: box(x - 1.5, y + 1, x - 0.5, y + 3) },
	];

	// Plans the way back to the thing: the truck faces away from it and backs
	// its pulley over it, first pulling forward if it is too close to back up.
	const plan = (): Step => {
		span = spanUnder(host.world, m.x, m.y);
		const lo = Math.min(span.x1 + HALF, (span.x1 + span.x2) / 2);
		const hi = Math.max(span.x2 - HALF, lo);
		const away = m.x - cx;
		const facing: 1 | -1 =
			Math.abs(away) > 20 ? (away > 0 ? 1 : -1) : hi - cx > cx - lo ? 1 : -1;
		const target = clamp(cx + BEHIND * facing, lo, hi);
		const stops = [target];
		if ((m.x - target) * facing < PULL / 2) {
			const forward = clamp(target + PULL * facing, lo, hi);
			if ((forward - m.x) * facing > 0) stops.unshift(forward);
		}
		m.facing = facing;
		phase = { kind: "approach", t: 0, stops };
		truck = true;
		host.disguise(TOW_TRUCK);
		host.engine = 0.2;
		host.cue(VROOM);
		host.say(SAID.start);
		host.feel("angry", 8);
		return "carried";
	};

	// Drives towards `x` at `speed`; how far it went.
	const drive = (x: number, speed: number, dt: number) => {
		const step = clamp(x - m.x, -speed * dt, speed * dt);
		m.x += step;
		m.vx = 0;
		m.vy = 0;
		host.roll += step / WHEEL;
		return step;
	};

	const steps: Record<Phase["kind"], (dt: number) => Step | undefined> = {
		room: () => {
			const walk = makeRoom(host, HALF, phase.t);
			return walk ?? plan();
		},
		approach: (dt) => {
			if (phase.kind !== "approach") return "carried";
			const stop = phase.stops[0];
			if (stop === undefined || phase.t > APPROACH) {
				phase = { kind: "hook", t: 0 };
				host.engine = 0.15;
				return "carried";
			}
			const step = drive(stop, SPEED, dt);
			if (Math.abs(stop - m.x) < 0.5) phase.stops.shift();
			const backing = step * m.facing < 0;
			host.engine = backing ? 0.3 : 0.35;
			if (backing && clock - beeped >= BEEP_EVERY) {
				beeped = clock;
				host.cue(BEEP);
				if (!shouted) {
					shouted = true;
					const [x, y] = host.place([0, -20]);
					host.mess.shout("BEEP BEEP BEEP", x, y - 40);
				}
			}
			return "carried";
		},
		hook: () => {
			if (phase.t < HOOK) return "carried";
			host.cue(CLANK);
			host.shake = Math.max(host.shake, 1);
			show(0, 1, 0);
			phase = { kind: "lift", t: 0 };
			host.cue(WINCH);
			return "carried";
		},
		lift: () => {
			const k = ease(clamp(phase.t / LIFT, 0, 1));
			const to = hung();
			show(lerp(0, to.dx, k), lerp(1, to.dy, k), lerp(0, to.angle, k));
			if (phase.t < LIFT) return "carried";
			phase = { kind: "tow", t: 0, speed: 0 };
			host.cue(SCRAPE);
			return "carried";
		},
		tow: (dt) => {
			if (phase.kind !== "tow") return "carried";
			phase.speed = Math.min(TOW_SPEED, phase.speed + 120 * dt);
			const end = m.facing > 0 ? span.x2 - HALF : span.x1 + HALF;
			const step = drive(end, phase.speed, dt);
			host.engine = 0.4 + phase.speed / 300;
			const to = hung();
			const rattle = Math.sin(clock * 37);
			show(to.dx, to.dy - Math.abs(rattle) * 0.8, to.angle + rattle * 0.03);
			// Sparks where its far end scrapes along.
			const scrape = cx + to.dx - m.facing * (w / 2);
			if (host.random() < dt * 40)
				host.particles.push(...dust(host.random, scrape, m.y, 2));
			host.shake = Math.max(host.shake, 0.6);
			if (phase.t < TOW && Math.abs(step) > 0.01) return "carried";
			// Dropped flat where it is.
			show(to.dx, m.y - h / 2 - cy, 0);
			letGo(host);
			host.engine = 0.12;
			host.cue(CLANK);
			host.cue(HONK);
			host.shake = Math.max(host.shake, 2);
			host.particles.push(...dust(host.random, cx + to.dx, m.y, 8));
			const [x, y] = host.place([0, -20]);
			host.mess.shout("TOWED!", x, y - 40);
			host.mess.toss(
				TICKET,
				[cx + to.dx, m.y - h - 4],
				-m.facing * between(host.random, 20, 50),
				-between(host.random, 110, 150),
				between(host.random, -8, 8),
			);
			host.cue(CLINK);
			host.say(SAID.towed);
			phase = { kind: "lie", t: 0 };
			return { input: NO_INPUT };
		},
		lie: () => {
			if (phase.t < LIE) return { input: NO_INPUT };
			putBack();
			truck = false;
			host.engine = undefined;
			host.disguise(undefined);
			phase = { kind: "leave", t: 0 };
			return { input: NO_INPUT };
		},
		leave: () => (phase.t < LEAVE ? { input: NO_INPUT } : undefined),
	};

	return {
		update(dt) {
			clock += dt;
			phase.t += dt;
			return steps[phase.kind](dt);
		},
		draw(draw) {
			// The beacon's flashes either side of it and over it.
			if (!truck || Math.floor(clock * 5) % 2 === 1) return;
			for (const flash of [
				box(5, -19.5, 6.5, -18.5),
				box(10.5, -19.5, 12, -18.5),
				box(8, -22.5, 9, -21),
			])
				draw.poly("tip", flash, [8, -17]);
		},
		scenery() {
			if (!truck) return [];
			const tip = host.place(TIP);
			switch (phase.kind) {
				case "approach":
					return [
						...chain(tip, [tip[0], tip[1] + 3]),
						...hook([tip[0], tip[1] + 3]),
					];
				case "hook": {
					// The hook goes up to where the chain will hold it.
					const k = ease(clamp(phase.t / HOOK, 0, 1));
					const [x, y] = held();
					const end: Point = [lerp(tip[0], x, k), lerp(tip[1] + 3, y - 3, k)];
					return [...chain(tip, end), ...hook(end)];
				}
				case "lift":
				case "tow":
					return chain(tip, held());
				default:
					return [];
			}
		},
		stop() {
			putBack();
			if (
				phase.kind !== "room" &&
				phase.kind !== "lie" &&
				phase.kind !== "leave"
			)
				letGo(host);
		},
	};
};
