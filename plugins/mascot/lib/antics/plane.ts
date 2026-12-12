// A paper plane: Yap leaps up to a label, rips it off, folds it with a few
// quick tilts and throws it, and the label flies as a plane: a loop, swoops
// over the window and a nosedive that sticks it nose first into a panel's
// top, quivering, while Yap cheers. Then it glides home.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { World } from "../world.ts";
import {
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { BOING, RIP } from "./noises.ts";
import {
	byDistance,
	hangable,
	hangFrom,
	leapAt,
	leapTime,
	letGo,
	middleOf,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	grab: [
		"I need this more than you.",
		"Your docs are better as aircraft.",
		"Nobody reads this anyway.",
		"Repurposing your UI.",
		"Air mail!",
		"This label is cleared for takeoff.",
	],
	cheer: [
		"Ten out of ten. No notes.",
		"Did you see that?! DID YOU?",
		"Physics is my intern.",
		"Stick the landing, baby!",
		"Better aim than your git blame.",
		"Deployed. Straight into prod.",
		"That's going on my LinkedIn.",
		"Pilot of the year. Again.",
	],
};

const SHOUTS = ["BULLSEYE!", "NAILED IT!", "180!!!", "HOLE IN ONE!"] as const;

const CROUCH = 0.3;
const TUG = 0.5;
const FOLDS = 4;
const FOLD = 0.24;
const WIND = 0.35;
const FLIGHT = 4;
const STUCK = 1.8;
const HOP_AGAIN = 0.7;
const BACK = 0.7;
// The loop's radius and how much slower than the rest it goes, so it reads
// as one; how far the dive starts from where the plane sticks, and how much
// faster it goes.
const LOOP = 22;
const LOOP_PACE = 0.45;
const DIVE = 55;
const DIVE_PACE = 2.2;
// How steep the dive is: across for each down.
const SLANT = 0.35;
// How far its nose goes into the panel.
const SINK = 2;

const FOLD_CUE: Cue = [hiss(0, 0.07, 0.07, "bandpass", 3200, 2000)];

const WHOOSH: Cue = [hiss(0, 0.5, 0.09, "bandpass", 500, 2600)];

// A falling bomb's whistle, for the nosedive.
const WHISTLE: Cue = [tone("sine", 1800, 0, 0.6, 0.08, 500)];

const THUNK: Cue = [
	tone("sine", 170, 0, 0.2, 0.22, 60),
	hiss(0, 0.12, 0.1, "lowpass", 1200, 300),
	// The quiver.
	tone("triangle", 240, 0.05, 0.6, 0.06, 200, 0.1),
];

const CHEER: Cue = [
	tone("pulse25", 523, 0, 0.1, 0.07),
	tone("pulse25", 659, 0.09, 0.1, 0.07),
	tone("pulse25", 784, 0.18, 0.1, 0.07),
	tone("pulse25", 1047, 0.27, 0.4, 0.08, undefined, 0.03),
	hiss(0.27, 0.6, 0.05, "bandpass", 1500),
];

// A label Yap can hang from, or else an icon, one of the nearest.
const pickLabel = (host: AnticHost, grips: readonly Grip[]) => {
	const m = host.mover;
	const all = hangable(onScreen(grips, host.world, 60), host.world);
	const labels = all.filter((grip) => grip.x2 - grip.x1 > 16);
	const near = byDistance(labels.length > 0 ? labels : all, [m.x, m.y]);
	return near.length === 0 ? undefined : oneOf(host.random, near.slice(0, 5));
};

// Where the plane sticks: a point on a panel's top, or else the floor.
const target = (host: AnticHost): Point => {
	const { world, random } = host;
	const tops = world.platforms.filter(
		(top) => top.x2 - top.x1 > 40 && top.y > 30 && top.y < world.floor,
	);
	if (tops.length === 0)
		return [between(random, world.width * 0.2, world.width * 0.8), world.floor];
	const top = oneOf(random, tops);
	const x1 = Math.max(top.x1 + 15, 20);
	const x2 = Math.min(top.x2 - 15, world.width - 20);
	return [x1 < x2 ? between(random, x1, x2) : (top.x1 + top.x2) / 2, top.y];
};

// A smooth curve through the points, each piece from one point to the next.
const catmullRom = (
	p0: Point,
	p1: Point,
	p2: Point,
	p3: Point,
	u: number,
): Point => {
	const at = (a: number, b: number, c: number, d: number) =>
		0.5 *
		(2 * b +
			(c - a) * u +
			(2 * a - 5 * b + 4 * c - d) * u * u +
			(3 * b - a - 3 * c + d) * u * u * u);
	return [at(p0[0], p1[0], p2[0], p3[0]), at(p0[1], p1[1], p2[1], p3[1])];
};

type Path = { points: readonly Point[]; times: readonly number[] };

// The flight from `from`, the way Yap faces: a loop, a swoop to the far
// side and back, and the dive to `middle`, where the plane's middle ends.
const flightPath = (
	world: World,
	from: Point,
	facing: 1 | -1,
	middle: Point,
	dive: Point,
): Path => {
	const inside = ([x, y]: Point): Point => [
		clamp(x, 10, world.width - 10),
		clamp(y, 8, world.floor - 6),
	];
	const [x, y] = from;
	const bottom = inside([x + facing * 28, y - 22]);
	const [bx, by] = bottom;
	const w = world.width;
	const h = world.floor;
	const before: Point = [
		middle[0] - dive[0] * DIVE,
		middle[1] - dive[1] * DIVE,
	];
	const points = [
		from,
		bottom,
		inside([bx + facing * LOOP, by - LOOP]),
		inside([bx, by - 2 * LOOP]),
		inside([bx - facing * LOOP, by - LOOP]),
		inside([bx + facing * 6, by]),
		inside([w * (0.5 + 0.38 * facing), h * 0.22]),
		inside([w * (0.5 - 0.38 * facing), h * 0.4]),
		inside([(w * 0.5 + before[0]) / 2, h * 0.12]),
		inside(before),
		middle,
	];
	// Each piece takes as long as it is long, the loop slower and the dive
	// faster, all of it FLIGHT seconds.
	const pace = (k: number) =>
		k >= 1 && k <= 4 ? LOOP_PACE : k === points.length - 2 ? DIVE_PACE : 1;
	const lengths = points.slice(1).map((point, k) => {
		const last = points[k] ?? point;
		return Math.hypot(point[0] - last[0], point[1] - last[1]) / pace(k);
	});
	const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
	const times = [0];
	for (const length of lengths)
		times.push((times.at(-1) ?? 0) + (length / total) * FLIGHT);
	return { points, times };
};

// Where on the path the plane is at `t`, and which piece it is on.
const along = (path: Path, t: number) => {
	const { points, times } = path;
	let k = 0;
	while (k < points.length - 2 && (times[k + 1] ?? FLIGHT) < t) k++;
	const start = times[k] ?? 0;
	const end = times[k + 1] ?? FLIGHT;
	const u = clamp((t - start) / Math.max(end - start, 1e-6), 0, 1);
	const point = (i: number) => points[clamp(i, 0, points.length - 1)] ?? [0, 0];
	return {
		piece: k,
		at: catmullRom(point(k - 1), point(k), point(k + 1), point(k + 2), u),
	};
};

type Phase =
	| { kind: "crouch"; t: number }
	| { kind: "leap"; t: number; from: Point; time: number }
	| { kind: "tug"; t: number }
	| { kind: "fall"; t: number }
	| { kind: "fold"; t: number }
	| { kind: "wind"; t: number }
	| { kind: "flight"; t: number; path: Path }
	| { kind: "stuck"; t: number; angle: number }
	| { kind: "back"; t: number };

export const plane: AnticStart = (host, grips) => {
	const label = pickLabel(host, grips);
	if (label === undefined) return undefined;
	const m = host.mover;
	const half = (label.x2 - label.x1) / 2;
	let putBack = false;
	let phase: Phase = { kind: "crouch", t: 0 };
	// Where the label's middle is while Yap holds or throws it.
	let spot = middleOf(label);
	m.facing = spot[0] < m.x ? -1 : 1;
	host.stretch(0.3);

	// The label over Yap's hand, at `angle` over its tilt.
	const carry = (angle = 0) => {
		const [hx, hy] = host.place(host.shape.hand);
		spot = [hx, hy - (label.y2 - label.y1) / 2];
		showAt(label, spot, (0.35 + angle) * m.facing);
	};

	const takeOff = (): Phase => {
		const [tx, ty] = target(host);
		const across = Math.sign(tx - host.world.width / 2) || 1;
		const length = Math.hypot(SLANT, 1);
		const dive: Point = [(across * SLANT) / length, 1 / length];
		const middle: Point = [
			tx - dive[0] * (half - SINK),
			ty - dive[1] * (half - SINK),
		];
		host.cue(WHOOSH);
		host.stretch(0.3);
		host.lean = 0;
		return {
			kind: "flight",
			t: 0,
			path: flightPath(host.world, spot, m.facing, middle, dive),
		};
	};

	const giveBack = () => {
		if (putBack) return;
		putBack = true;
		label.putBack();
	};

	const steps: Record<Phase["kind"], (dt: number) => Step | undefined> = {
		crouch: () => {
			if (phase.t < CROUCH) return { input: NO_INPUT };
			const from: Point = [m.x, m.y];
			phase = {
				kind: "leap",
				t: 0,
				from,
				time: leapTime(from, hangFrom(label)),
			};
			host.cue(BOING);
			host.stretch(-0.3);
			host.particles.push(...dust(host.random, m.x, m.y, 5));
			return "carried";
		},
		leap: () => {
			if (phase.kind !== "leap") return "carried";
			[m.x, m.y] = leapAt(phase.from, hangFrom(label), phase.t / phase.time);
			m.grounded = false;
			if (phase.t < phase.time) return "carried";
			phase = { kind: "tug", t: 0 };
			host.say(SAID.grab);
			return "carried";
		},
		tug: () => {
			const shake = Math.abs(Math.sin(phase.t * 22)) * 1.5;
			const [x, y] = hangFrom(label);
			m.x = x;
			m.y = y + shake;
			label.move(0, shake, Math.sin(phase.t * 30) * 0.12);
			if (phase.t < TUG) return "carried";
			host.cue(RIP);
			host.shake = Math.max(host.shake, 2);
			host.particles.push(...dust(host.random, x, label.y2, 6));
			letGo(host);
			phase = { kind: "fall", t: 0 };
			return { input: NO_INPUT };
		},
		fall: () => {
			carry();
			if (!m.grounded) return { input: NO_INPUT };
			m.facing = m.x < host.world.width / 2 ? 1 : -1;
			phase = { kind: "fold", t: 0 };
			return { input: NO_INPUT };
		},
		fold: (dt) => {
			const fold = Math.floor(phase.t / FOLD);
			if (Math.floor((phase.t - dt) / FOLD) !== fold && fold < FOLDS) {
				host.cue(FOLD_CUE);
				host.stretch(0.06);
			}
			carry(fold % 2 === 0 ? -0.9 : 0.5);
			if (phase.t >= FOLDS * FOLD) phase = { kind: "wind", t: 0 };
			return { input: NO_INPUT };
		},
		wind: () => {
			host.lean = -0.3 * m.facing * clamp(phase.t / WIND, 0, 1);
			carry(-0.4);
			if (phase.t >= WIND) phase = takeOff();
			return { input: NO_INPUT };
		},
		flight: (dt) => {
			if (phase.kind !== "flight") return { input: NO_INPUT };
			const was = along(phase.path, phase.t - dt);
			const now = along(phase.path, phase.t);
			const [x, y] = now.at;
			const [wx, wy] = was.at;
			const nose = Math.atan2(y - wy, x - wx);
			spot = now.at;
			showAt(label, spot, nose);
			m.facing = x < m.x ? -1 : 1;
			const pieces = phase.path.points.length - 1;
			if (now.piece !== was.piece && now.piece === 3) host.cue(WHOOSH);
			if (now.piece !== was.piece && now.piece === pieces - 1)
				host.cue(WHISTLE);
			if (phase.t < FLIGHT) return { input: NO_INPUT };
			const last = phase.path.points.at(-2) ?? spot;
			const angle = Math.atan2(y - last[1], x - last[0]);
			phase = { kind: "stuck", t: 0, angle };
			host.cue(THUNK);
			host.shake = Math.max(host.shake, 3);
			host.particles.push(
				...dust(
					host.random,
					x + Math.cos(angle) * half,
					y + Math.sin(angle) * half,
					6,
				),
			);
			host.cue(CHEER);
			host.feel("happy", STUCK + 1);
			host.say(SAID.cheer);
			host.mess.shout(oneOf(host.random, SHOUTS), m.x, Math.max(4, m.y - 50));
			return { input: { ...NO_INPUT, jumpPressed: true, jumpHeld: true } };
		},
		stuck: (dt) => {
			if (phase.kind !== "stuck") return { input: NO_INPUT };
			const quiver = 0.15 * Math.exp(-2.5 * phase.t) * Math.sin(45 * phase.t);
			showAt(label, spot, phase.angle + quiver);
			const hop = passed(phase.t - dt, phase.t, HOP_AGAIN) && m.grounded;
			if (phase.t < STUCK)
				return { input: { ...NO_INPUT, jumpPressed: hop, jumpHeld: hop } };
			giveBack();
			phase = { kind: "back", t: 0 };
			return { input: NO_INPUT };
		},
		back: () =>
			phase.t < BACK || !m.grounded ? { input: NO_INPUT } : undefined,
	};

	return {
		update(dt) {
			phase.t += dt;
			return steps[phase.kind](dt);
		},
		draw() {},
		stop() {
			if (phase.kind === "leap" || phase.kind === "tug") letGo(host);
			host.lean = 0;
			giveBack();
		},
	};
};
