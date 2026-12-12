// Warp's tunnel: its shape where Yap rides, how what lies further down it
// is seen, and what lies along it, laid out from the run's number as Yap
// rides on. Hazards come a set time apart at the speed Yap cruises there,
// each with a way through that rings lead to; boost pads; and a portal into
// each zone, with a heart ring after it. Distances run along the tunnel,
// x across the shaft, y down the field.
import type { Point, Random } from "../math.ts";
import { SHAFT_W, SHAFT_X, seeded } from "./field.ts";

// Field y of Yap's feet on its board, and of the tunnel's floor under it.
export const FLOOR = 128;
export const GROUND = 134;
// The highest Yap's feet go, so its head stays under the ceiling.
export const CEILING = 34;
// How far behind Yap the eye is, in tunnel units: what is level with Yap is
// seen at full size, what is that far again at half.
export const EYE = 80;
// The tunnel's cross-section level with Yap, in field pixels: a flat floor,
// upright walls at the shaft's sides and a ceiling with bevelled corners.
export const PROFILE: readonly Point[] = [
	[SHAFT_X, GROUND],
	[SHAFT_X + SHAFT_W, GROUND],
	[SHAFT_X + SHAFT_W, 46],
	[SHAFT_X + SHAFT_W - 26, 12],
	[SHAFT_X + 26, 12],
	[SHAFT_X, 46],
];
const TOP = 12;

export const ZONE_LENGTH = 8000;
export const ZONE_KINDS = 4;

// The zone at a distance down the tunnel; after the last kind they come
// round again, faster.
export const zoneAt = (distance: number) =>
	Math.max(0, Math.floor(distance / ZONE_LENGTH));

// How fast Yap cruises at a distance, in tunnel units a second, before
// boosts and hyperspace.
export const cruise = (distance: number) =>
	250 + Math.min(330, Math.max(0, distance) * 0.0075);

// Where a point level with Yap at field (x, y) is seen `z` further down the
// tunnel, looking towards `v`, and how much smaller it is there.
export const project = (
	x: number,
	y: number,
	z: number,
	v: Point,
): readonly [number, number, number] => {
	const s = EYE / (EYE + z);
	return [v[0] + (x - v[0]) * s, v[1] + (y - v[1]) * s, s];
};

// A box across the tunnel: x across the shaft, y down the field.
export type Rect = { x1: number; y1: number; x2: number; y2: number };

// Yap on its board, its feet at `feet`.
export const boxOf = (x: number, feet: number): Rect => ({
	x1: x - 6,
	y1: feet - 16,
	x2: x + 6,
	y2: feet + 3,
});

// Yap's middle, where rings are taken.
export const middleOf = (feet: number) => feet - 8;
export const RING_REACH = 12;

// `at` is how far down the tunnel a piece lies; `done` once Yap passed it.
type Base = { at: number; done: boolean };
// A ring to fly through; a heart ring gives a heart back.
export type Ring = Base & {
	kind: "ring";
	x: number;
	y: number;
	heart: boolean;
};
// A block in the way; a crystal one breaks when Yap dashes, slams or
// strikes into it.
export type Block = Base & { kind: "block"; rect: Rect; crystal: boolean };
// A wall across the whole tunnel but for a hole.
export type Gate = Base & { kind: "gate"; hole: Rect };
// A bar turning about its middle, `spin` radians a second.
export type Spinner = Base & {
	kind: "spinner";
	x: number;
	y: number;
	spin: number;
	phase: number;
};
// Lava on the floor from `at` for `length`, across x1 to x2.
export type Lava = Base & {
	kind: "lava";
	length: number;
	x1: number;
	x2: number;
};
// A pad on the floor that speeds Yap up.
export type Pad = Base & { kind: "pad"; x1: number; x2: number };
// The way into the next zone.
export type Portal = Base & { kind: "portal"; zone: number };
export type Piece = Ring | Block | Gate | Spinner | Lava | Pad | Portal;
export type Hazard = Block | Gate | Spinner;

export const PAD_LENGTH = 60;
export const SPINNER_REACH = 80;
export const SPINNER_HALF = 3;

const full = (y1: number, y2: number): Rect => ({
	x1: 0,
	y1,
	x2: SHAFT_W,
	y2,
});

const overlaps = (a: Rect, b: Rect) =>
	a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;

const pointToRect = (x: number, y: number, r: Rect) =>
	Math.hypot(Math.max(r.x1 - x, 0, x - r.x2), Math.max(r.y1 - y, 0, y - r.y2));

// The spinner's ends at `time`, in shaft x and field y.
export const barOf = (
	spinner: Spinner,
	time: number,
): readonly [Point, Point] => {
	const angle = spinner.phase + spinner.spin * time;
	const dx = Math.cos(angle) * SPINNER_REACH;
	const dy = Math.sin(angle) * SPINNER_REACH;
	return [
		[spinner.x - dx, spinner.y - dy],
		[spinner.x + dx, spinner.y + dy],
	];
};

// How far a box is from what a hazard blocks when Yap passes it at `time`:
// below 0 it is hit, a little over 0 is a near miss.
export const clearance = (hazard: Hazard, box: Rect, time: number) => {
	switch (hazard.kind) {
		case "block": {
			const r = hazard.rect;
			if (overlaps(box, r)) return -1;
			return Math.max(
				r.x1 - box.x2,
				box.x1 - r.x2,
				r.y1 - box.y2,
				box.y1 - r.y2,
			);
		}
		case "gate": {
			const h = hazard.hole;
			return Math.min(
				box.x1 - h.x1,
				h.x2 - box.x2,
				box.y1 - h.y1,
				h.y2 >= GROUND ? Number.POSITIVE_INFINITY : h.y2 - box.y2,
			);
		}
		case "spinner": {
			const [a, b] = barOf(hazard, time);
			let nearest = Number.POSITIVE_INFINITY;
			for (let k = 0; k <= 32; k++) {
				const x = a[0] + ((b[0] - a[0]) * k) / 32;
				const y = a[1] + ((b[1] - a[1]) * k) / 32;
				nearest = Math.min(nearest, pointToRect(x, y, box));
			}
			return nearest - SPINNER_HALF;
		}
	}
};

// Whether Yap stands in lava there.
export const inLava = (lava: Lava, x: number) =>
	x + 4 > lava.x1 && x - 4 < lava.x2;

export type RowKind =
	| "hurdle"
	| "bar"
	| "half"
	| "pillars"
	| "gate"
	| "lava"
	| "crystal"
	| "spinner";

// The kinds of hazard each kind of zone brings, and how often.
const KINDS: readonly (readonly (readonly [RowKind, number])[])[] = [
	[
		["hurdle", 3],
		["bar", 3],
		["half", 3],
		["pillars", 2],
	],
	[
		["hurdle", 2],
		["bar", 2],
		["half", 1],
		["pillars", 2],
		["gate", 4],
		["lava", 4],
	],
	[
		["hurdle", 1],
		["bar", 2],
		["pillars", 1],
		["gate", 2],
		["lava", 2],
		["crystal", 4],
		["spinner", 3],
	],
	[
		["hurdle", 2],
		["bar", 2],
		["half", 2],
		["pillars", 2],
		["gate", 3],
		["lava", 2],
		["crystal", 3],
		["spinner", 3],
	],
];

// The first hazards teach the moves one at a time.
const FIRST: readonly RowKind[] = ["hurdle", "bar", "half"];

// Where laying has got to.
export type Layer = {
	random: Random;
	// The distance of the next hazard.
	next: number;
	// How many hazards and portals are laid.
	rows: number;
	portals: number;
	last: RowKind | undefined;
	// Where Yap's middle passed the last hazard, which rings lead on from.
	safe: Point;
};

export const layer = (seed: number): Layer => ({
	random: seeded(seed),
	next: 900,
	rows: 0,
	portals: 0,
	last: undefined,
	safe: [SHAFT_W / 2, middleOf(FLOOR)],
});

// How hard the tunnel is at a distance, 0 to 1.
const pressure = (distance: number) => Math.min(1, distance / 45000);

// Seconds between hazards at a distance, at the speed Yap cruises there.
export const spacing = (distance: number) => 1.45 - 0.6 * pressure(distance);

type Row = { pieces: Piece[]; safe: Point };

const between = (random: Random, low: number, high: number) =>
	low + random() * (high - low);

const STAND = middleOf(FLOOR);

const row = (kind: RowKind, at: number, random: Random): Row => {
	const block = (rect: Rect, crystal = false): Block => ({
		kind: "block",
		at,
		done: false,
		rect,
		crystal,
	});
	switch (kind) {
		case "hurdle":
			return {
				pieces: [block(full(GROUND - 12, GROUND))],
				safe: [between(random, 20, 100), STAND - 22],
			};
		case "bar":
			return {
				pieces: [block(full(TOP, FLOOR - 24))],
				safe: [between(random, 20, 100), STAND],
			};
		case "half": {
			const left = random() < 0.5;
			return {
				pieces: [
					block(
						left
							? { x1: 0, y1: TOP, x2: SHAFT_W / 2, y2: GROUND }
							: { x1: SHAFT_W / 2, y1: TOP, x2: SHAFT_W, y2: GROUND },
					),
				],
				safe: [left ? 90 : 30, STAND],
			};
		}
		case "pillars": {
			const gap = between(random, 24, 96);
			const pieces = [
				{ x1: gap - 38, x2: gap - 15 },
				{ x1: gap + 15, x2: gap + 38 },
			]
				.map(({ x1, x2 }) => ({
					x1: Math.max(0, x1),
					x2: Math.min(SHAFT_W, x2),
				}))
				.filter(({ x1, x2 }) => x2 - x1 > 4)
				.map(({ x1, x2 }) => block({ x1, y1: TOP, x2, y2: GROUND }));
			return { pieces, safe: [gap, STAND] };
		}
		case "gate": {
			const x = between(random, 22, 98);
			const raised = random() < 0.4 ? 14 : 0;
			const bottom = raised === 0 ? GROUND : GROUND - raised;
			const hole = { x1: x - 17, y1: bottom - 32, x2: x + 17, y2: bottom };
			return {
				pieces: [{ kind: "gate", at, done: false, hole }],
				safe: [x, raised === 0 ? STAND : STAND - 16],
			};
		}
		case "lava": {
			const length = cruise(at) * between(random, 0.22, 0.36);
			const side = random();
			const [x1, x2] =
				side < 0.5 ? [0, SHAFT_W] : side < 0.75 ? [0, 72] : [48, SHAFT_W];
			const safe: Point =
				x2 - x1 === SHAFT_W
					? [between(random, 20, 100), STAND - 22]
					: [x1 === 0 ? 100 : 20, STAND];
			return {
				pieces: [{ kind: "lava", at, done: false, length, x1, x2 }],
				safe,
			};
		}
		case "crystal": {
			if (random() < 0.4) {
				const left = random() < 0.5;
				const half = (crystal: boolean, onLeft: boolean) =>
					block(
						onLeft
							? { x1: 0, y1: TOP, x2: SHAFT_W / 2, y2: GROUND }
							: { x1: SHAFT_W / 2, y1: TOP, x2: SHAFT_W, y2: GROUND },
						crystal,
					);
				return {
					pieces: [half(true, left)],
					safe: [left ? 90 : 30, STAND],
				};
			}
			return {
				pieces: [block(full(TOP, GROUND), true)],
				safe: [between(random, 20, 100), STAND],
			};
		}
		case "spinner":
			return {
				pieces: [
					{
						kind: "spinner",
						at,
						done: false,
						x: SHAFT_W / 2,
						y: 76,
						spin: (random() < 0.5 ? -1 : 1) * between(random, 1, 1.6),
						phase: random() * Math.PI,
					},
				],
				safe: [random() < 0.5 ? 14 : 106, STAND],
			};
	}
};

const pickKind = (layer: Layer, zone: number): RowKind => {
	const first = FIRST[layer.rows];
	if (first !== undefined) return first;
	const kinds = (KINDS[zone % ZONE_KINDS] ?? []).filter(
		([kind]) => kind !== layer.last,
	);
	const total = kinds.reduce((sum, [, weight]) => sum + weight, 0);
	let roll = layer.random() * total;
	for (const [kind, weight] of kinds) {
		roll -= weight;
		if (roll < 0) return kind;
	}
	return "hurdle";
};

// Rings from one way through to the next, hopping now and then.
const ringsBetween = (
	random: Random,
	from: Point,
	to: Point,
	start: number,
	end: number,
): Ring[] => {
	const count = 3 + Math.floor(random() * 3);
	const hop = random() < 0.35 ? 22 : 0;
	const rings: Ring[] = [];
	for (let k = 0; k < count; k++) {
		const f = count === 1 ? 0.5 : k / (count - 1);
		const arc = Math.sin(f * Math.PI) * hop;
		rings.push({
			kind: "ring",
			at: start + (end - start) * f,
			done: false,
			x: from[0] + (to[0] - from[0]) * f,
			y: Math.max(84, from[1] + (to[1] - from[1]) * f - arc),
			heart: false,
		});
	}
	return rings;
};

// Lays the tunnel on to `until`, after what is laid already.
export const lay = (layer: Layer, until: number): Piece[] => {
	const pieces: Piece[] = [];
	while (layer.next < until) {
		const at = layer.next;
		const gap = cruise(at) * spacing(at);
		const boundary = (layer.portals + 1) * ZONE_LENGTH;
		if (at + gap * 0.5 > boundary) {
			// A quiet stretch either side of the portal, and a heart after it.
			layer.portals++;
			pieces.push({
				kind: "portal",
				at: boundary,
				done: false,
				zone: layer.portals,
			});
			pieces.push({
				kind: "ring",
				at: boundary + 260,
				done: false,
				x: SHAFT_W / 2,
				y: STAND,
				heart: true,
			});
			layer.safe = [SHAFT_W / 2, STAND];
			layer.next = boundary + cruise(boundary) * 2;
			continue;
		}
		const kind = pickKind(layer, zoneAt(at));
		const made = row(kind, at, layer.random);
		const before = at - gap;
		if (layer.rows > 0 && kind !== "spinner" && layer.random() < 0.75)
			pieces.push(
				...ringsBetween(
					layer.random,
					layer.safe,
					made.safe,
					before + gap * 0.3,
					at - gap * 0.18,
				),
			);
		else if (layer.rows > 0 && layer.random() < 0.5) {
			const x = layer.safe[0];
			pieces.push({
				kind: "pad",
				at: before + gap * 0.35,
				done: false,
				x1: Math.max(0, x - 22),
				x2: Math.min(SHAFT_W, x + 22),
			});
		}
		pieces.push(...made.pieces);
		layer.safe = made.safe;
		layer.last = kind;
		layer.rows++;
		layer.next = at + gap;
	}
	return pieces;
};
