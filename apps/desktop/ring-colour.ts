// The app icon with its ring in another colour, for a notification's icon
// (docs/decisions/0126-os-notifications.md).

export type Rgb = readonly [number, number, number];

export const hexRgb = (hex: string): Rgb => {
	const value = Number.parseInt(hex.replace("#", ""), 16);
	return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
};

// How far a pixel may be from the line between the background and the ring
// and still count as a blend of the two: the edges of the ring's stroke.
const TOLERANCE = 12;

const dot = (a: Rgb, b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Rgb, b: Rgb): Rgb => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const channel = (value: number) =>
	Math.max(0, Math.min(255, Math.round(value)));

// A copy of a BGRA bitmap with every pixel that is the ring's colour, or a
// blend of it with the background, in the colour `to`, blended the same
// way. Pixels of other colours, such as the stem's, stay as they are.
export const recolourRing = (
	bitmap: Uint8Array,
	{ ring, background, to }: { ring: Rgb; background: Rgb; to: Rgb },
): Uint8Array => {
	const out = Uint8Array.from(bitmap);
	const axis = minus(ring, background);
	const length = dot(axis, axis);
	const target = minus(to, background);
	for (let at = 0; at + 3 < out.length; at += 4) {
		const pixel: Rgb = [out[at + 2] ?? 0, out[at + 1] ?? 0, out[at] ?? 0];
		const offset = minus(pixel, background);
		const share = dot(offset, axis) / length;
		if (share <= 0 || share > 1.05) continue;
		const off = minus(offset, [
			share * axis[0],
			share * axis[1],
			share * axis[2],
		]);
		if (dot(off, off) > TOLERANCE * TOLERANCE) continue;
		out[at + 2] = channel(background[0] + share * target[0]);
		out[at + 1] = channel(background[1] + share * target[1]);
		out[at] = channel(background[2] + share * target[2]);
	}
	return out;
};
