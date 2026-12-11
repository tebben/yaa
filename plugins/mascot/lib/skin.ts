// The goo of Yap's outline: each point of the outline is pulled back to its
// place by a spring, and its neighbours drag it along, so a pop or a morph
// flows instead of snapping. Offsets are in world art pixels, already
// facing. The skin cannot fold over itself, and offsets too small to see
// snap to zero, so a Yap that stands still is pixel-still.
import { clamp, item, type Point } from "./math.ts";
import { OUTLINE_POINTS } from "./shapes.ts";

const STIFFNESS = 380;
const DAMPING = 0.45;
const NEIGHBOUR_PULL = 120;
const MAX_STRETCH = 2.6;

export type Skin = {
	offsets: [number, number][];
	speeds: [number, number][];
	// How freely each point moves: tips swing, the base stays put.
	weights: number[];
};

const weightsOf = (outline: readonly Point[]) => {
	const reach = Math.max(...outline.map(([x, y]) => Math.hypot(x, y + 3)));
	return outline.map(([x, y]) =>
		clamp((Math.hypot(x, y + 3) / reach) ** 1.6, 0.08, 1),
	);
};

export const skin = (outline: readonly Point[]): Skin => ({
	offsets: Array.from({ length: OUTLINE_POINTS }, () => [0, 0]),
	speeds: Array.from({ length: OUTLINE_POINTS }, () => [0, 0]),
	weights: weightsOf(outline),
});

export const reweigh = (s: Skin, outline: readonly Point[]) => {
	s.weights = weightsOf(outline);
};

// Throws every point outward from `centre`, as a transformation's pop.
export const pop = (
	s: Skin,
	outline: readonly Point[],
	centre: Point,
	strength: number,
	facing: 1 | -1,
) => {
	for (const [i, [x, y]] of outline.entries()) {
		const dx = x - centre[0];
		const dy = y - centre[1];
		const length = Math.hypot(dx, dy) || 1;
		const speed = item(s.speeds, i);
		speed[0] += (dx / length) * strength * facing;
		speed[1] += (dy / length) * strength;
	}
};

// Leaves the skin behind as its outline moves from `from` to `to`, so the
// shape flows rather than snaps.
export const lag = (
	s: Skin,
	from: readonly Point[],
	to: readonly Point[],
	facing: 1 | -1,
) => {
	for (const [i, offset] of s.offsets.entries()) {
		const [ax, ay] = item(from, i);
		const [bx, by] = item(to, i);
		offset[0] -= (bx - ax) * 0.55 * facing;
		offset[1] -= (by - ay) * 0.55;
	}
};

// Every edge keeps pointing the way its outline's edge points, at a third
// of its length at least, so the skin cannot fold or cross itself.
export const unfold = (s: Skin, outline: readonly Point[], facing: 1 | -1) => {
	for (let pass = 0; pass < 3; pass++) {
		for (let i = 0; i < OUTLINE_POINTS; i++) {
			const [ax, ay] = item(outline, i);
			const [bx, by] = item(outline, i + 1);
			const ex = (bx - ax) * facing;
			const ey = by - ay;
			const length = Math.hypot(ex, ey) || 1e-6;
			const tx = ex / length;
			const ty = ey / length;
			const a = item(s.offsets, i);
			const b = item(s.offsets, i + 1);
			const along = (ex + b[0] - a[0]) * tx + (ey + b[1] - a[1]) * ty;
			const least = length * 0.35;
			if (along < least) {
				const push = (least - along) / 2;
				a[0] -= tx * push;
				a[1] -= ty * push;
				b[0] += tx * push;
				b[1] += ty * push;
			}
		}
	}
};

// One step of `dt` seconds for an outline facing `facing`.
export const settle = (
	s: Skin,
	outline: readonly Point[],
	facing: 1 | -1,
	dt: number,
) => {
	const damping = 2 * DAMPING * Math.sqrt(STIFFNESS);
	const substeps = 2;
	const h = dt / substeps;
	for (let sub = 0; sub < substeps; sub++) {
		for (const [i, offset] of s.offsets.entries()) {
			const speed = item(s.speeds, i);
			const before = item(s.offsets, i - 1);
			const after = item(s.offsets, i + 1);
			for (const axis of [0, 1] as const) {
				const force =
					-STIFFNESS * offset[axis] -
					damping * speed[axis] +
					NEIGHBOUR_PULL * (before[axis] + after[axis] - 2 * offset[axis]);
				speed[axis] += force * h;
			}
		}
		for (const [i, offset] of s.offsets.entries()) {
			const speed = item(s.speeds, i);
			offset[0] += speed[0] * h;
			offset[1] += speed[1] * h;
			const stretch = Math.hypot(offset[0], offset[1]);
			const most = MAX_STRETCH * (0.35 + 0.65 * item(s.weights, i));
			if (stretch > most) {
				offset[0] *= most / stretch;
				offset[1] *= most / stretch;
			}
		}
	}
	unfold(s, outline, facing);
	for (const [i, offset] of s.offsets.entries()) {
		const speed = item(s.speeds, i);
		if (
			Math.abs(offset[0]) + Math.abs(offset[1]) < 0.06 &&
			Math.abs(speed[0]) + Math.abs(speed[1]) < 0.6
		) {
			offset[0] = 0;
			offset[1] = 0;
			speed[0] = 0;
			speed[1] = 0;
		}
	}
};

// The average offset around a point of the form, so faces and costumes
// ride the goo.
export const offsetAt = (
	s: Skin,
	outline: readonly Point[],
	at: Point,
): Point => {
	let sx = 0;
	let sy = 0;
	let total = 0;
	for (const [i, [x, y]] of outline.entries()) {
		const weight = Math.exp(-((x - at[0]) ** 2 + (y - at[1]) ** 2) / 18);
		const offset = item(s.offsets, i);
		total += weight;
		sx += weight * offset[0];
		sy += weight * offset[1];
	}
	return total > 1e-6 ? [sx / total, sy / total] : [0, 0];
};
