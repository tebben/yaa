// Turns Yap's picture into pixels: fills its materials, shades them by rule
// (light from above, an ink line around hard parts, dither low on the goo),
// lets the glowing parts light the body, and adds the particles and the light
// its moves leave. Writes an RGBA image and a second one of what glows, for
// the bloom.
import { CRACK_LIFE, NOTE_LIFE } from "./antics/mess.ts";
import type { Material } from "./forms.ts";
import { advance, glyph } from "./glyphs.ts";
import { clamp, item, mix, type Rgb, TAU, WHITE } from "./math.ts";
import { ECHO_LIFE, GHOST_LIFE, RING_LIFE, shockwave } from "./moves.ts";
import {
	DUST,
	EYE,
	GOO_DARK,
	GOO_LIGHT,
	GOO_MIDDLE,
	INK,
	SHADES,
	STAR,
} from "./palette.ts";
import {
	emptyBox,
	grow,
	materialId,
	materialOf,
	type PixelBox,
	type Pixels,
	raster,
	stamp,
} from "./raster.ts";
import type { Yap } from "./yap.ts";

const LIGHT_RADIUS = 4;
// How much the glowing parts tint the body near them.
const BODY_LIGHT = 0.2;

type Glowing = "eye" | "eyeHi" | "band" | "tip";

const GLOWING: readonly Glowing[] = ["eye", "eyeHi", "band", "tip"];

const glows = (material: Material): material is Glowing =>
	GLOWING.some((glowing) => glowing === material);

// What lights the body: not the particles, so a still Yap stays still.
const LIGHTS = new Set(GLOWING.map(materialId));
const SOFT: ReadonlySet<Material> = new Set(["goo", "rim", "shine"]);

export type Canvas = Pixels & {
	image: Uint8ClampedArray<ArrayBuffer>;
	glow: Uint8ClampedArray<ArrayBuffer>;
};

export const canvas = (width: number, height: number): Canvas => ({
	width,
	height,
	buffer: new Uint8Array(width * height),
	image: new Uint8ClampedArray(width * height * 4),
	glow: new Uint8ClampedArray(width * height * 4),
});

// Empties the box, which a frame before drew.
export const clear = (c: Canvas, box: PixelBox) => {
	if (box.right < box.left) return;
	for (
		let j = Math.max(0, box.top);
		j <= Math.min(c.height - 1, box.bottom);
		j++
	) {
		const from = j * c.width + Math.max(0, box.left);
		const to = j * c.width + Math.min(c.width - 1, box.right);
		c.buffer.fill(0, from, to + 1);
		c.image.fill(0, from * 4, (to + 1) * 4);
		c.glow.fill(0, from * 4, (to + 1) * 4);
	}
};

// Paints a pixel; `glow` is how strongly it feeds the bloom.
const put = (
	c: Canvas,
	box: PixelBox,
	i: number,
	j: number,
	colour: Rgb,
	alpha = 255,
	glow = 0,
) => {
	if (i < 0 || j < 0 || i >= c.width || j >= c.height) return;
	const o = (j * c.width + i) * 4;
	if (c.image[o + 3] === 0 || alpha === 255) {
		c.image[o] = colour[0];
		c.image[o + 1] = colour[1];
		c.image[o + 2] = colour[2];
		c.image[o + 3] = alpha;
	}
	if (glow > 0) {
		const s = (alpha / 255) * glow;
		c.glow[o] = Math.max(c.glow[o] ?? 0, colour[0] * s);
		c.glow[o + 1] = Math.max(c.glow[o + 1] ?? 0, colour[1] * s);
		c.glow[o + 2] = Math.max(c.glow[o + 2] ?? 0, colour[2] * s);
		c.glow[o + 3] = 255;
	}
	grow(box, i, j);
};

const paintParticles = (c: Canvas, box: PixelBox, yap: Yap, glow: Rgb) => {
	for (const p of yap.particles) {
		const fade = 1 - p.age / p.life;
		const i = Math.floor(p.x);
		const j = Math.floor(p.y);
		switch (p.kind) {
			case "dust":
				put(c, box, i, j, DUST, 200 * fade);
				break;
			case "drop":
				put(c, box, i, j, GOO_LIGHT);
				put(c, box, i, j + 1, GOO_DARK);
				break;
			case "splat": {
				const alpha = 255 * Math.min(1, fade * 2);
				for (let x = -p.width; x <= p.width; x++) {
					put(c, box, i + x, j, x ? GOO_MIDDLE : GOO_LIGHT, alpha);
				}
				break;
			}
			case "wall": {
				const alpha = 255 * Math.min(1, fade * 2);
				for (let y = 0; y < p.length + p.drip; y++) {
					put(c, box, i, j + y, y < p.length ? GOO_LIGHT : GOO_MIDDLE, alpha);
				}
				put(c, box, i, Math.round(j + p.length + p.drip), GOO_LIGHT, alpha);
				break;
			}
		}
	}
	for (const [x, y] of yap.stars())
		put(c, box, x, y, mix(STAR, glow, 0.2), 255, 1);
};

// A Z rising from a napping Yap.
const Z = ["###", "..#", ".#.", "#..", "###"];

// The light Yap's moves leave: shockwaves and the arcs of a roar or a
// crack, glowing afterimages, and the Zs of a nap.
const paintMarks = (c: Canvas, box: PixelBox, yap: Yap, glow: Rgb) => {
	const dot = (x: number, y: number, colour: Rgb, alpha: number) =>
		put(c, box, Math.round(x), Math.round(y), colour, 255 * alpha, alpha);
	for (const ring of yap.rings) {
		if (ring.age < 0) continue;
		if (ring.full) {
			const { radius, alpha } = shockwave(ring.age);
			// Young, a shockwave is two pixels thick and nearly white.
			const colour = mix(glow, WHITE, Math.max(0, 0.5 - ring.age * 2));
			const thick = ring.age < 0.2 ? 2 : 1;
			// A slam's runs along the surface: flat, and only its upper half.
			const squash = ring.flat ? 0.22 : 0.85;
			for (let k = 0; k < thick; k++) {
				const r = radius - k;
				for (let a = 0; a < TAU; a += 0.5 / r) {
					if (ring.flat && Math.sin(a) > 0) continue;
					dot(
						ring.x + Math.cos(a) * r,
						ring.y + Math.sin(a) * r * squash,
						colour,
						alpha,
					);
				}
			}
			continue;
		}
		const r = 2 + ring.age * 26;
		const dir = yap.mover.facing;
		for (let a = -0.9; a <= 0.9; a += 0.6 / r) {
			dot(
				ring.x + Math.cos(a) * r * dir,
				ring.y + Math.sin(a) * r,
				glow,
				1 - ring.age / RING_LIFE,
			);
		}
	}
	for (const ghost of yap.trail) {
		const alpha = 0.85 * (1 - ghost.age / GHOST_LIFE);
		for (const [dx, dy] of [
			[-1, -1],
			[0, -1],
			[-1, 0],
			[0, 0],
		] as const)
			dot(ghost.x + dx, ghost.y + dy, glow, alpha);
	}
	paintMess(dot, yap, glow);
	if (!yap.asleep()) return;
	const [x, y] = yap.place([3, -22]);
	for (let k = 0; k < 3; k++) {
		const q = (yap.t * 0.45 + k / 3) % 1;
		const alpha = Math.sin(q * Math.PI);
		for (const [row, line] of Z.entries()) {
			for (const [i, cell] of [...line].entries()) {
				if (cell === "#") dot(x + q * 8 + i, y - q * 14 + row, glow, alpha);
			}
		}
	}
};

// A note rising from a street organ.
const NOTE = ["..##", "..#.", "..#.", "###.", "##.."];

type Dot = (x: number, y: number, colour: Rgb, alpha: number) => void;

// The light of Yap's antics: cracks in the glass where a can hit it, a street
// organ's notes, and shouts such as YEET!, twice the font's size.
const paintMess = (dot: Dot, yap: Yap, glow: Rgb) => {
	const { cracks, notes, shouts } = yap.mess;
	const white = mix(glow, WHITE, 0.7);
	for (const crack of cracks) {
		const alpha = Math.min(1, 2 * (1 - crack.age / CRACK_LIFE));
		for (const [[ax, ay], [bx, by]] of crack.lines) {
			const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
			for (let k = 0; k <= steps; k++)
				dot(
					ax + ((bx - ax) * k) / steps,
					ay + ((by - ay) * k) / steps,
					white,
					alpha,
				);
		}
	}
	for (const note of notes) {
		const alpha = Math.sin((note.age / NOTE_LIFE) * Math.PI);
		const x = note.x + Math.sin(note.age * 5 + note.sway) * 2;
		for (const [row, line] of NOTE.entries())
			for (const [i, cell] of [...line].entries())
				if (cell === "#") dot(x + i, note.y + row, glow, alpha);
	}
	for (const shout of shouts) {
		// It pops in and blinks out.
		if (shout.age > 1 && Math.floor(shout.age * 10) % 2 === 1) continue;
		const width = [...shout.text].reduce((w, char) => w + advance(char), 0) * 2;
		// Centred over where it was shouted, inside the window.
		let x = clamp(shout.x - width / 2, 1, yap.world.width - width - 1);
		for (const char of shout.text) {
			for (const [row, line] of glyph(char).entries())
				for (const [i, cell] of [...line].entries())
					if (cell === "#")
						for (const [dx, dy] of [
							[0, 0],
							[1, 0],
							[0, 1],
							[1, 1],
						] as const)
							dot(x + i * 2 + dx, shout.y + row * 2 + dy, white, 1);
			x += advance(char) * 2;
		}
	}
};

// Paints Yap glowing in `glow`; the box of the pixels it painted.
export const paint = (c: Canvas, yap: Yap, glow: Rgb): PixelBox => {
	const box = emptyBox();
	const { polygons, sprites } = yap.picture();
	const body = emptyBox();
	raster(polygons, c, body);
	stamp(sprites, c, body);
	if (body.right >= body.left) {
		paintBody(c, box, body, yap, glow);
		paintEchoes(c, box, body, yap, glow);
	}
	paintParticles(c, box, yap, glow);
	paintMarks(c, box, yap, glow);
	return box;
};

const paintBody = (
	c: Canvas,
	box: PixelBox,
	body: PixelBox,
	yap: Yap,
	glow: Rgb,
) => {
	const { width, height, buffer } = c;
	const at = (i: number, j: number) =>
		i < 0 || j < 0 || i >= width || j >= height
			? 0
			: (buffer[j * width + i] ?? 0);
	const lights: number[] = [];
	for (let j = body.top; j <= body.bottom; j++) {
		for (let i = body.left; i <= body.right; i++) {
			if (LIGHTS.has(at(i, j))) lights.push(i, j);
		}
	}
	const reach = LIGHT_RADIUS * LIGHT_RADIUS;
	const tall = Math.max(1, body.bottom - body.top);
	// The dither belongs to Yap, not the screen, so it does not crawl as Yap
	// moves.
	const ox = Math.round(yap.mover.x);
	const oy = Math.round(yap.mover.y);
	for (let j = body.top - 1; j <= body.bottom + 1; j++) {
		for (let i = body.left - 1; i <= body.right + 1; i++) {
			const material = materialOf(at(i, j));
			if (material === undefined) {
				const near = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)]
					.map(materialOf)
					.filter((m) => m !== undefined);
				if (near.length === 0) continue;
				// Around something that glows the outline glows a little too.
				if (near.every(glows))
					put(c, box, i, j, mix(glow, INK, 0.45), 255, 0.5);
				else put(c, box, i, j, INK);
				continue;
			}
			const up = materialOf(at(i, j - 1));
			const down = materialOf(at(i, j + 1));
			if (glows(material)) {
				put(c, box, i, j, ...glowing(material, up, down, glow));
				continue;
			}
			const left = materialOf(at(i - 1, j));
			const right = materialOf(at(i + 1, j));
			// Edges between hard materials get an ink line; goo, rim and shine
			// blend.
			const edge = (m: Material | undefined) =>
				m === undefined ||
				(m !== material &&
					!(SOFT.has(m) && SOFT.has(material)) &&
					m !== "void" &&
					!glows(m));
			let tone = 1;
			if (material !== "void") {
				if (edge(up) || left === undefined) tone = 2;
				else if (edge(down) || edge(right)) tone = 0;
				if (material === "goo" && tone === 1) {
					const low = (j - body.top) / tall;
					if ((low > 0.7 && (i - ox + j - oy) & 1) || low > 0.88) tone = 0;
				}
			}
			let colour = item(SHADES[material], tone);
			if (lights.length > 0) {
				let light = 0;
				for (let e = 0; e < lights.length; e += 2) {
					const dx = item(lights, e) - i;
					const dy = item(lights, e + 1) - j;
					light += Math.exp(-(dx * dx + dy * dy) / reach);
				}
				// The face's hollow stays dark: that is what makes it a face.
				const most = material === "void" ? BODY_LIGHT * 0.25 : BODY_LIGHT;
				colour = mix(colour, glow, Math.min(most, light * 0.08));
			}
			put(c, box, i, j, colour);
		}
	}
};

// A dash's afterimages: Yap's shape as it is now, where it was, glowing,
// near white when new and fading. Behind Yap, as what is painted first
// stays, and the newest over the older.
const paintEchoes = (
	c: Canvas,
	box: PixelBox,
	body: PixelBox,
	yap: Yap,
	glow: Rgb,
) => {
	if (yap.echoes.length === 0) return;
	const shape: [number, number][] = [];
	for (let j = body.top; j <= body.bottom; j++)
		for (let i = body.left; i <= body.right; i++)
			if ((c.buffer[j * c.width + i] ?? 0) !== 0) shape.push([i, j]);
	const x = Math.round(yap.mover.x);
	const y = Math.round(yap.mover.y);
	for (const echo of yap.echoes) {
		const dx = echo.x - x;
		const dy = echo.y - y;
		if (dx === 0 && dy === 0) continue;
		const fade = 1 - echo.age / ECHO_LIFE;
		const colour = mix(glow, WHITE, 0.6 * fade);
		for (const [i, j] of shape)
			put(c, box, i + dx, j + dy, colour, 200 * fade, 0.7 * fade);
	}
};

// A glowing pixel's colour, alpha and bloom: the eyes bloom less so their
// shape reads through the glow, and the tip most of all.
const glowing = (
	material: Glowing,
	up: Material | undefined,
	down: Material | undefined,
	glow: Rgb,
): [Rgb, number, number] => {
	switch (material) {
		case "eyeHi":
			return [WHITE, 255, 0.5];
		case "eye":
			return [mix(EYE, glow, 0.28), 255, 0.5];
		case "tip":
			return [mix(glow, WHITE, up === undefined ? 0.75 : 0.45), 255, 2.6];
		case "band":
			return [
				up === undefined
					? mix(glow, WHITE, 0.4)
					: down === undefined
						? mix(glow, INK, 0.35)
						: glow,
				255,
				1,
			];
	}
};
