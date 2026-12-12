// How Warp draws what is in its tunnel at its depth, seen towards the
// vanishing point: rings, blocks, gates, spinners, lava, boost pads and
// portals; the motes that stream past; Yap's board and its shadow; and the
// banners and the warp meter over it all.
import type { Point } from "../math.ts";
import { INK, rainbow, tint, WARP, type WarpZone } from "./art.ts";
import { FIELD_H, FIELD_W, SHAFT_X } from "./field.ts";
import { drawText, measure } from "./font.svelte.ts";
import {
	type Block,
	barOf,
	EYE,
	FLOOR,
	type Gate,
	GROUND,
	type Lava,
	PAD_LENGTH,
	type Pad,
	type Piece,
	type Portal,
	PROFILE,
	project,
	type Ring,
	SPINNER_HALF,
	type Spinner,
} from "./warp-map.ts";

// What every piece is drawn against.
export type Scene = {
	vanish: Point;
	distance: number;
	time: number;
	speed: number;
	zone: WarpZone;
	// Hyperspace, 0 to 1, pulls rings to Yap's middle.
	hyper: number;
	yap: Point;
};

// A speck at field (x, y) where it would be level with Yap, `at` down the
// tunnel, moving across and along it. A streak is drawn as a line along the
// tunnel, longer the faster Yap goes.
export type Mote = {
	x: number;
	y: number;
	at: number;
	vx: number;
	vy: number;
	vat: number;
	fall: number;
	age: number;
	life: number;
	color: string;
	size: number;
	streak: boolean;
};

// How deep a block is, in tunnel units.
const DEEP = 12;
// Nearer than this, what passes the eye is not drawn.
export const NEAREST = -EYE * 0.8;

type Quad = readonly [number, number][];
type Corners = readonly [
	[number, number],
	[number, number],
	[number, number],
	[number, number],
];

const fill = (c: CanvasRenderingContext2D, points: Quad, color: string) => {
	c.fillStyle = color;
	c.beginPath();
	for (const [i, [x, y]] of points.entries()) {
		if (i === 0) c.moveTo(x, y);
		else c.lineTo(x, y);
	}
	c.closePath();
	c.fill();
};

const stroke = (
	c: CanvasRenderingContext2D,
	points: Quad,
	color: string,
	width: number,
	closed = true,
) => {
	c.strokeStyle = color;
	c.lineWidth = width;
	c.beginPath();
	for (const [i, [x, y]] of points.entries()) {
		if (i === 0) c.moveTo(x, y);
		else c.lineTo(x, y);
	}
	if (closed) c.closePath();
	c.stroke();
};

// The tunnel's cross-section `z` down it.
const outline = (z: number, v: Point): Quad =>
	PROFILE.map(([x, y]) => {
		const [px, py] = project(x, y, z, v);
		return [px, py];
	});

const clipTo = (c: CanvasRenderingContext2D, z: number, v: Point) => {
	c.beginPath();
	for (const [i, [x, y]] of outline(z, v).entries()) {
		if (i === 0) c.moveTo(x, y);
		else c.lineTo(x, y);
	}
	c.closePath();
	c.clip();
};

// A one-pixel frame, crisp.
const frame = (
	c: CanvasRenderingContext2D,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	color: string,
) => {
	const l = Math.round(x1);
	const t = Math.round(y1);
	const w = Math.max(1, Math.round(x2) - l);
	const h = Math.max(1, Math.round(y2) - t);
	c.fillStyle = color;
	c.fillRect(l, t, w, 1);
	c.fillRect(l, t + h - 1, w, 1);
	c.fillRect(l, t, 1, h);
	c.fillRect(l + w - 1, t, 1, h);
};

// Bright as it comes near, so what is about to arrive stands out.
const edgeOf = (zone: WarpZone, z: number) => (z < 220 ? zone.hot : zone.edge);

const drawRing = (c: CanvasRenderingContext2D, ring: Ring, scene: Scene) => {
	const z = ring.at - scene.distance;
	let x = SHAFT_X + ring.x;
	let y = ring.y;
	if (scene.hyper > 0) {
		const pull = Math.max(0, Math.min(1, 1 - z / 500)) ** 2 * scene.hyper;
		x += (scene.yap[0] - x) * pull;
		y += (scene.yap[1] - y) * pull;
	}
	const [cx, cy, s] = project(x, y, z, scene.vanish);
	const r = 9 * s;
	if (r < 0.6) return;
	const [rim, shine, back] = ring.heart
		? [WARP.heart[0], WARP.heart[1], WARP.heart[0]]
		: WARP.ring;
	c.globalAlpha *= 0.18;
	c.fillStyle = rim;
	c.beginPath();
	c.arc(cx, cy, r + 2.5 * s, 0, Math.PI * 2);
	c.fill();
	c.globalAlpha /= 0.18;
	const count = Math.max(10, Math.ceil(r * 7));
	const thick = s > 0.55 ? 2 : 1;
	const spin = scene.time * 5 + ring.at;
	for (let k = 0; k < count; k++) {
		const a = (k / count) * Math.PI * 2;
		const px = Math.round(cx + Math.cos(a) * r);
		const py = Math.round(cy + Math.sin(a) * r * 1.05);
		const lit = Math.cos(a - spin) > 0.75;
		c.fillStyle = lit ? shine : Math.sin(a) > 0.3 ? back : rim;
		c.fillRect(px, py, thick, thick);
	}
	if (ring.heart && r > 4) drawText(c, "♥", cx - 2, cy - 3, WARP.heart[1]);
};

const drawBlock = (c: CanvasRenderingContext2D, block: Block, scene: Scene) => {
	const z = block.at - scene.distance;
	const v = scene.vanish;
	const r = block.rect;
	const [ax, ay, s] = project(SHAFT_X + r.x1, r.y1, z, v);
	const [bx, by] = project(SHAFT_X + r.x2, r.y2, z, v);
	const [cx, cy] = project(SHAFT_X + r.x1, r.y1, z + DEEP, v);
	const [dx, dy] = project(SHAFT_X + r.x2, r.y2, z + DEEP, v);
	const zone = scene.zone;
	const crystal = block.crystal;
	c.save();
	clipTo(c, z, v);
	const side = crystal ? WARP.crystal[3] : zone.block;
	fill(
		c,
		[
			[ax, ay],
			[bx, ay],
			[dx, cy],
			[cx, cy],
		],
		side,
	);
	fill(
		c,
		[
			[ax, by],
			[bx, by],
			[dx, dy],
			[cx, dy],
		],
		side,
	);
	fill(
		c,
		[
			[ax, ay],
			[ax, by],
			[cx, dy],
			[cx, cy],
		],
		side,
	);
	fill(
		c,
		[
			[bx, ay],
			[bx, by],
			[dx, dy],
			[dx, cy],
		],
		side,
	);
	c.fillStyle = crystal ? WARP.crystal[0] : zone.block;
	c.fillRect(
		Math.round(ax),
		Math.round(ay),
		Math.round(bx - ax),
		Math.round(by - ay),
	);
	if (crystal) {
		// Facets, and a glint running over them.
		c.globalAlpha *= 0.7;
		for (let k = 1; k < 5; k++) {
			const f = k / 5;
			stroke(
				c,
				[
					[ax + (bx - ax) * f, ay],
					[ax + (bx - ax) * (1 - f), by],
				],
				WARP.crystal[1],
				1,
				false,
			);
		}
		c.globalAlpha /= 0.7;
		const glint = (scene.time * 0.8 + block.at * 0.001) % 1;
		const gx = ax + (bx - ax) * glint;
		stroke(
			c,
			[
				[gx, ay],
				[gx - (by - ay) * 0.4, by],
			],
			WARP.crystal[2],
			Math.max(1, (2 * (bx - ax)) / 120),
			false,
		);
		frame(c, ax, ay, bx, by, z < 220 ? WARP.crystal[2] : WARP.crystal[1]);
	} else {
		// Warning stripes, the same on every hazard in every zone.
		c.save();
		c.beginPath();
		c.rect(ax, ay, bx - ax, by - ay);
		c.clip();
		c.globalAlpha *= 0.22;
		const gap = Math.max(3, 8 * s);
		const tall = by - ay;
		for (let x = ax - tall; x < bx; x += gap)
			stroke(
				c,
				[
					[x, by],
					[x + tall, ay],
				],
				zone.edge,
				Math.max(1, gap * 0.4),
				false,
			);
		c.restore();
		frame(c, ax, ay, bx, by, edgeOf(zone, z));
		if (s > 0.45) frame(c, ax + 1, ay + 1, bx - 1, by - 1, zone.edge);
	}
	c.restore();
};

const drawGate = (c: CanvasRenderingContext2D, gate: Gate, scene: Scene) => {
	const z = gate.at - scene.distance;
	const v = scene.vanish;
	const h = gate.hole;
	const [ax, ay] = project(SHAFT_X + h.x1, h.y1, z, v);
	const [bx, by] = project(SHAFT_X + h.x2, h.y2, z, v);
	const [cx, cy] = project(SHAFT_X + h.x1, h.y1, z + DEEP, v);
	const [dx, dy] = project(SHAFT_X + h.x2, h.y2, z + DEEP, v);
	const zone = scene.zone;
	const wall = outline(z, v);
	c.fillStyle = zone.block;
	c.beginPath();
	for (const [i, [x, y]] of wall.entries()) {
		if (i === 0) c.moveTo(x, y);
		else c.lineTo(x, y);
	}
	c.closePath();
	c.rect(ax, ay, bx - ax, by - ay);
	c.fill("evenodd");
	// The hole's inside, as deep as the wall.
	fill(
		c,
		[
			[ax, ay],
			[bx, ay],
			[dx, cy],
			[cx, cy],
		],
		zone.block,
	);
	fill(
		c,
		[
			[ax, ay],
			[ax, by],
			[cx, dy],
			[cx, cy],
		],
		zone.block,
	);
	fill(
		c,
		[
			[bx, ay],
			[bx, by],
			[dx, dy],
			[dx, cy],
		],
		zone.block,
	);
	stroke(c, wall, zone.edge, 1);
	frame(c, ax, ay, bx, by, edgeOf(zone, z));
	if (z < 400) {
		// The way through blinks as it nears.
		const base = c.globalAlpha;
		c.globalAlpha = base * (0.25 + 0.25 * Math.sin(scene.time * 14));
		frame(c, ax - 1, ay - 1, bx + 1, by + 1, zone.hot);
		c.globalAlpha = base;
	}
};

const drawSpinner = (
	c: CanvasRenderingContext2D,
	spinner: Spinner,
	scene: Scene,
) => {
	const z = spinner.at - scene.distance;
	const v = scene.vanish;
	const zone = scene.zone;
	const base = c.globalAlpha;
	c.save();
	clipTo(c, z, v);
	// Two fading copies of where it just was, for its swing.
	for (const [k, lag] of [0.08, 0.04, 0].entries()) {
		const [a, b] = barOf(spinner, scene.time - lag);
		const [ax, ay, s] = project(SHAFT_X + a[0], a[1], z, v);
		const [bx, by] = project(SHAFT_X + b[0], b[1], z, v);
		const length = Math.hypot(bx - ax, by - ay) || 1;
		// A little fatter than it hits, so what looks like a near miss is one.
		const half = Math.max(1, (SPINNER_HALF + 1) * s);
		const nx = (-(by - ay) / length) * half;
		const ny = ((bx - ax) / length) * half;
		const bar: Quad = [
			[ax + nx, ay + ny],
			[bx + nx, by + ny],
			[bx - nx, by - ny],
			[ax - nx, ay - ny],
		];
		c.globalAlpha = base * (k === 2 ? 1 : 0.18 * (k + 1));
		fill(c, bar, zone.block);
		stroke(c, bar, zone.edge, Math.max(1, s * 1.5));
		if (k === 2)
			stroke(
				c,
				[
					[ax, ay],
					[bx, by],
				],
				edgeOf(zone, z),
				Math.max(1, s),
				false,
			);
	}
	c.globalAlpha = base;
	const [hx, hy, s] = project(SHAFT_X + spinner.x, spinner.y, z, v);
	c.fillStyle = zone.hot;
	c.beginPath();
	c.arc(hx, hy, Math.max(1, 4 * s), 0, Math.PI * 2);
	c.fill();
	c.restore();
};

// A stretch of the floor from `z` for `length`, across x1 to x2.
const floorQuad = (
	x1: number,
	x2: number,
	z: number,
	length: number,
	v: Point,
): Corners | undefined => {
	const near = Math.max(z, NEAREST);
	const far = z + length;
	if (far <= near) return undefined;
	const corner = (x: number, d: number): [number, number] => {
		const [px, py] = project(SHAFT_X + x, GROUND, d, v);
		return [px, py];
	};
	return [corner(x1, near), corner(x2, near), corner(x2, far), corner(x1, far)];
};

const drawLava = (c: CanvasRenderingContext2D, lava: Lava, scene: Scene) => {
	const z = lava.at - scene.distance;
	const v = scene.vanish;
	const pool = floorQuad(lava.x1, lava.x2, z, lava.length, v);
	if (pool === undefined) return;
	fill(c, pool, WARP.lava[3]);
	// Bands of molten rock flowing towards Yap.
	const step = 9;
	const start = Math.max(z, NEAREST);
	for (let d = start; d < z + lava.length; d += step) {
		const band = Math.floor((d + scene.distance + scene.time * 40) / step);
		const quad = floorQuad(
			lava.x1,
			lava.x2,
			d,
			Math.min(step * 0.6, z + lava.length - d),
			v,
		);
		if (quad === undefined) continue;
		fill(c, quad, band % 3 === 0 ? WARP.lava[1] : WARP.lava[0]);
	}
	const [n0, n1, f1, f0] = pool;
	stroke(c, [n0, n1], WARP.lava[2], 1, false);
	stroke(c, [f0, f1], WARP.lava[2], 1, false);
};

const drawPad = (c: CanvasRenderingContext2D, pad: Pad, scene: Scene) => {
	const z = pad.at - scene.distance;
	const v = scene.vanish;
	const quad = floorQuad(pad.x1, pad.x2, z, PAD_LENGTH, v);
	if (quad === undefined) return;
	fill(c, quad, WARP.pad[2]);
	stroke(c, quad, WARP.pad[0], 1);
	const mid = (pad.x1 + pad.x2) / 2;
	for (let k = 0; k < 3; k++) {
		const d = z + ((k / 3 + scene.time * 2.2) % 1) * (PAD_LENGTH - 12);
		if (d < NEAREST) continue;
		const at = (x: number, dd: number): [number, number] => {
			const [px, py] = project(SHAFT_X + x, GROUND, dd, v);
			return [px, py];
		};
		stroke(
			c,
			[at(pad.x1 + 4, d), at(mid, d + 12), at(pad.x2 - 4, d)],
			k === 0 ? WARP.pad[1] : WARP.pad[0],
			1,
			false,
		);
	}
};

const drawPortal = (
	c: CanvasRenderingContext2D,
	portal: Portal,
	scene: Scene,
) => {
	const z = portal.at - scene.distance;
	if (z <= 0) return;
	const v = scene.vanish;
	for (let k = 2; k >= 0; k--) {
		const ring = outline(z + k * 10, v);
		const [, , s] = project(0, 0, z + k * 10, v);
		stroke(c, ring, rainbow(scene.time * 0.8 + k * 0.12), Math.max(1, 3 * s));
	}
	c.globalAlpha *= 0.12;
	fill(c, outline(z, v), WARP.spark[0]);
	c.globalAlpha /= 0.12;
};

export const drawPiece = (
	c: CanvasRenderingContext2D,
	piece: Piece,
	scene: Scene,
) => {
	switch (piece.kind) {
		case "ring":
			drawRing(c, piece, scene);
			return;
		case "block":
			drawBlock(c, piece, scene);
			return;
		case "gate":
			drawGate(c, piece, scene);
			return;
		case "spinner":
			drawSpinner(c, piece, scene);
			return;
		case "lava":
			drawLava(c, piece, scene);
			return;
		case "pad":
			drawPad(c, piece, scene);
			return;
		case "portal":
			drawPortal(c, piece, scene);
			return;
	}
};

// The tunnel as lines, where the page has no WebGL for its shader: its
// cross-section every so far, fading down the tunnel, and its corners.
export const drawWireframe = (c: CanvasRenderingContext2D, scene: Scene) => {
	const zone = scene.zone;
	c.fillStyle = tint(zone.tunnel[0], 1);
	c.fillRect(0, 0, FIELD_W, FIELD_H);
	const step = 48;
	const first = -(scene.distance % step);
	for (let z = first; z < 1400; z += step) {
		if (z <= NEAREST) continue;
		c.globalAlpha = Math.max(0.08, 1 - z / 1400);
		stroke(c, outline(z, scene.vanish), zone.accent, 1);
	}
	c.globalAlpha = 0.5;
	for (const [x, y] of PROFILE) {
		const [nx, ny] = project(x, y, NEAREST, scene.vanish);
		stroke(
			c,
			[
				[nx, ny],
				[scene.vanish[0], scene.vanish[1]],
			],
			zone.accent,
			1,
			false,
		);
	}
	c.globalAlpha = 1;
};

// Whether a piece lies flat on the floor, under everything else.
export const onFloor = (piece: Piece) =>
	piece.kind === "lava" || piece.kind === "pad";

export const drawMote = (
	c: CanvasRenderingContext2D,
	mote: Mote,
	scene: Scene,
) => {
	const z = mote.at - scene.distance;
	if (z <= NEAREST) return;
	const [x, y, s] = project(mote.x, mote.y, z, scene.vanish);
	// Faint far away, and gone before it fills the view up close.
	c.globalAlpha =
		Math.max(0, 1 - mote.age / mote.life) *
		Math.min(1, s * 3) *
		Math.min(1, (z - NEAREST) / 70);
	if (mote.streak) {
		const [tx, ty] = project(
			mote.x,
			mote.y,
			z + 6 + scene.speed * 0.05,
			scene.vanish,
		);
		stroke(
			c,
			[
				[x, y],
				[tx, ty],
			],
			mote.color,
			Math.min(1.5, Math.max(1, mote.size * s * 0.6)),
			false,
		);
	} else {
		const size = Math.max(1, Math.round(mote.size * s));
		c.fillStyle = mote.color;
		c.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
	}
	c.globalAlpha = 1;
};

// Yap's hoverboard under its feet, its light flickering under it and its
// jet at the back.
export const drawBoard = (
	c: CanvasRenderingContext2D,
	x: number,
	feet: number,
	facing: 1 | -1,
	time: number,
) => {
	const left = SHAFT_X + Math.round(x) - 7;
	const y = Math.round(feet) + 1;
	c.fillStyle = WARP.board[2];
	c.fillRect(left + 1, y + 1, 12, 1);
	c.fillStyle = WARP.board[0];
	c.fillRect(left, y, 14, 1);
	c.fillStyle = WARP.board[1];
	c.fillRect(left + 3, y, 8, 1);
	c.fillStyle = WARP.board[0];
	c.fillRect(facing > 0 ? left + 14 : left - 1, y - 1, 1, 1);
	c.globalAlpha = 0.35 + 0.25 * Math.sin(time * 30);
	c.fillRect(left + 2, y + 2, 10, 1);
	const tail = facing > 0 ? left - 1 : left + 14;
	c.fillStyle = Math.sin(time * 47) > 0 ? WARP.spark[1] : WARP.spark[2];
	c.fillRect(tail - facing * (Math.sin(time * 61) > 0 ? 1 : 0), y, 1, 1);
	c.globalAlpha = 1;
};

// A shadow on the floor under Yap, smaller the higher it is.
export const drawShadow = (
	c: CanvasRenderingContext2D,
	x: number,
	feet: number,
) => {
	const high = Math.max(0, Math.min(1, (FLOOR - feet) / 90));
	const width = Math.round(14 * (1 - high * 0.6));
	c.globalAlpha = 1 - high * 0.6;
	c.fillStyle = WARP.shadow;
	c.fillRect(SHAFT_X + Math.round(x) - width / 2, GROUND - 1, width, 2);
	c.globalAlpha = 1;
};

// A banner across the top: its title drops in letter by letter, in its
// colour or the rainbow's, a line under it, and it fades.
export type Banner = {
	title: string;
	line: string;
	// When it showed, and for how long.
	from: number;
	for: number;
	color: string | undefined;
	scale: number;
};

export const drawBanner = (
	c: CanvasRenderingContext2D,
	banner: Banner,
	time: number,
) => {
	const age = time - banner.from;
	if (age < 0 || age > banner.for) return;
	const fade = Math.min(1, (banner.for - age) / 0.35);
	const scale = banner.scale;
	const width = measure(banner.title) * scale;
	let x = FIELD_W / 2 - width / 2;
	const top = banner.scale > 2 ? 44 : 26;
	for (const [k, char] of [...banner.title].entries()) {
		const t = Math.max(0, Math.min(1, (age - k * 0.035) / 0.18));
		if (t > 0) {
			c.globalAlpha = fade * t;
			const drop = (1 - t) ** 2 * -14;
			const wave =
				Math.sin(time * 8 + k * 0.7) * (banner.color === undefined ? 1.5 : 0.6);
			drawText(
				c,
				char,
				x,
				top + drop + wave,
				banner.color ?? rainbow(time * 0.9 + k * 0.07),
				{
					scale,
					shadow: INK.shadow,
				},
			);
		}
		x += measure(char) * scale + scale;
	}
	if (banner.line !== "" && age > 0.25) {
		c.globalAlpha = fade * Math.min(1, (age - 0.25) / 0.2);
		drawText(c, banner.line, FIELD_W / 2, top + 9 * scale + 2, INK.text, {
			align: "center",
			shadow: INK.shadow,
		});
	}
	c.globalAlpha = 1;
};

// The warp meter on the left wall, under the game's numbers: it fills with
// rings and near misses, and drains through hyperspace in the rainbow's
// colours.
export const drawMeter = (
	c: CanvasRenderingContext2D,
	filled: number,
	hyper: number,
	zone: WarpZone,
	time: number,
) => {
	const top = 110;
	drawText(c, "WARP", 4, top, hyper > 0 ? rainbow(time) : INK.muted, {
		shadow: INK.shadow,
	});
	c.fillStyle = INK.shadow;
	c.fillRect(4, top + 9, 50, 6);
	c.fillStyle = INK.lost;
	c.fillRect(5, top + 10, 48, 4);
	const width = Math.round(
		48 * Math.max(0, Math.min(1, hyper > 0 ? hyper : filled)),
	);
	for (let x = 0; x < width; x++) {
		c.fillStyle = hyper > 0 ? rainbow(time * 1.5 + x / 48) : zone.accent;
		c.fillRect(5 + x, top + 10, 1, 4);
	}
	if (hyper <= 0 && filled > 0.8) {
		c.globalAlpha = 0.5 + 0.5 * Math.sin(time * 12);
		c.fillStyle = WARP.spark[0];
		c.fillRect(5, top + 10, width, 1);
		c.globalAlpha = 1;
	}
};
