// Outlines in form space: art pixels, feet at y 0, facing +x.
import { item, lerp, type Point, TAU } from "./math.ts";

// Every outline has this many points, so any two can flow into each other.
export const OUTLINE_POINTS = 72;

const lengths = (path: readonly Point[]) => {
	const out = [0];
	let total = 0;
	for (let i = 1; i < path.length; i++) {
		const [ax, ay] = item(path, i - 1);
		const [bx, by] = item(path, i);
		total += Math.hypot(bx - ax, by - ay);
		out.push(total);
	}
	return out;
};

// The point `distance` along the path, and the path's normal there.
const pointAt = (
	path: readonly Point[],
	along: readonly number[],
	distance: number,
) => {
	let i = 1;
	while (i < along.length - 1 && item(along, i) < distance) i++;
	const [ax, ay] = item(path, i - 1);
	const [bx, by] = item(path, i);
	const from = item(along, i - 1);
	const t = (distance - from) / (item(along, i) - from || 1);
	const dx = bx - ax;
	const dy = by - ay;
	const length = Math.hypot(dx, dy) || 1;
	return {
		x: lerp(ax, bx, t),
		y: lerp(ay, by, t),
		nx: -dy / length,
		ny: dx / length,
	};
};

// A path with `count` spikes of falling height along it, as a dinosaur's back.
export const spiky = (
	path: readonly Point[],
	count: number,
	height: number,
): Point[] => {
	const along = lengths(path);
	const total = item(along, -1);
	const out: Point[] = [];
	for (let k = 0; k <= count * 2; k++) {
		const q = pointAt(path, along, (k / (count * 2)) * total);
		const h = k % 2 ? height * (1 - (0.45 * k) / (count * 2)) : 0;
		out.push([q.x + q.nx * h, q.y + q.ny * h]);
	}
	return out;
};

// Smooths a polygon (Chaikin) and resamples it to OUTLINE_POINTS points by
// arc length, starting at its first corner.
export const outline = (polygon: readonly Point[], smooth = 2): Point[] => {
	let points = polygon;
	for (let pass = 0; pass < smooth; pass++) {
		const next: Point[] = [item(points, 0)];
		for (let i = 0; i < points.length; i++) {
			const [ax, ay] = item(points, i);
			const [bx, by] = item(points, i + 1);
			if (i) next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
			next.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
		}
		points = next;
	}
	const closed = [...points, item(points, 0)];
	const along = lengths(closed);
	const total = item(along, -1);
	return Array.from({ length: OUTLINE_POINTS }, (_, k): Point => {
		const q = pointAt(closed, along, (k / OUTLINE_POINTS) * total);
		return [q.x, q.y];
	});
};

// A stadium from a to b of radius r, for limbs and trails.
export const capsule = (a: Point, b: Point, r: number): Point[] => {
	const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
	const points: Point[] = [];
	for (let i = 0; i <= 5; i++) {
		const t = angle + Math.PI / 2 + (i / 5) * Math.PI;
		points.push([a[0] + Math.cos(t) * r, a[1] + Math.sin(t) * r]);
	}
	for (let i = 0; i <= 5; i++) {
		const t = angle - Math.PI / 2 + (i / 5) * Math.PI;
		points.push([b[0] + Math.cos(t) * r, b[1] + Math.sin(t) * r]);
	}
	return points;
};

export const ellipse = (centre: Point, rx: number, ry: number): Point[] =>
	Array.from(
		{ length: 16 },
		(_, i): Point => [
			centre[0] + Math.cos((i / 16) * TAU) * rx,
			centre[1] + Math.sin((i / 16) * TAU) * ry,
		],
	);

export const box = (
	x1: number,
	y1: number,
	x2: number,
	y2: number,
): Point[] => [
	[x1, y1],
	[x2, y1],
	[x2, y2],
	[x1, y2],
];
