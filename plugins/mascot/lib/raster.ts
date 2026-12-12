// Fills polygons into a buffer of materials, one byte per art pixel, without
// anti-aliasing, so the shading after it works on whole pixels.
import type { Material } from "./forms.ts";
import { item, type Point } from "./math.ts";

export const MATERIALS: readonly Material[] = [
	"goo",
	"limb",
	"rim",
	"shine",
	"void",
	"metal",
	"bronze",
	"bronzeHi",
	"bone",
	"beard",
	"beardHi",
	"wood",
	"can",
	"paper",
	"bread",
	"leaf",
	"wrapper",
	"red",
	"orange",
	"yellow",
	"pink",
	"blue",
	"plastic",
	"cash",
	"eye",
	"eyeHi",
	"band",
	"tip",
];

// A material's byte; 0 is empty.
export const materialId = (material: Material) =>
	MATERIALS.indexOf(material) + 1;

export const materialOf = (id: number): Material | undefined =>
	MATERIALS[id - 1];

export type Polygon = { material: Material; points: readonly Point[] };

// A pixel sprite at a point, such as an eye.
export type Sprite = {
	rows: readonly string[];
	x: number;
	y: number;
	flip: boolean;
};

// The pixels a frame covers, inclusive; empty while `right` < `left`.
export type PixelBox = {
	left: number;
	top: number;
	right: number;
	bottom: number;
};

export const emptyBox = (): PixelBox => ({
	left: Number.POSITIVE_INFINITY,
	top: Number.POSITIVE_INFINITY,
	right: Number.NEGATIVE_INFINITY,
	bottom: Number.NEGATIVE_INFINITY,
});

export const grow = (box: PixelBox, x: number, y: number) => {
	box.left = Math.min(box.left, x);
	box.right = Math.max(box.right, x);
	box.top = Math.min(box.top, y);
	box.bottom = Math.max(box.bottom, y);
};

export type Pixels = { buffer: Uint8Array; width: number; height: number };

// Fills each polygon over the ones before it, sampling pixel centres.
export const raster = (
	polygons: readonly Polygon[],
	{ buffer, width, height }: Pixels,
	box: PixelBox,
) => {
	const crossings: number[] = [];
	for (const { material, points } of polygons) {
		const id = materialId(material);
		const ys = points.map(([, y]) => y);
		const top = Math.max(0, Math.floor(Math.min(...ys)));
		const bottom = Math.min(height - 1, Math.ceil(Math.max(...ys)));
		for (let j = top; j <= bottom; j++) {
			const yc = j + 0.5;
			crossings.length = 0;
			for (let k = 0; k < points.length; k++) {
				const [ax, ay] = item(points, k);
				const [bx, by] = item(points, k + 1);
				if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) {
					crossings.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
				}
			}
			crossings.sort((p, q) => p - q);
			for (let k = 0; k + 1 < crossings.length; k += 2) {
				const from = Math.max(0, Math.ceil(item(crossings, k) - 0.5));
				const to = Math.min(
					width - 1,
					Math.floor(item(crossings, k + 1) - 0.5),
				);
				for (let i = from; i <= to; i++) buffer[j * width + i] = id;
				if (from <= to) {
					grow(box, from, j);
					grow(box, to, j);
				}
			}
		}
	}
};

const EYE = materialId("eye");
const EYE_HIGHLIGHT = materialId("eyeHi");
const HOLLOW = materialId("void");

// Stamps sprites centred on their points.
export const stamp = (
	sprites: readonly Sprite[],
	{ buffer, width, height }: Pixels,
	box: PixelBox,
) => {
	for (const { rows, x, y, flip } of sprites) {
		const h = rows.length;
		const w = item(rows, 0).length;
		const left = Math.round(x - w / 2);
		const top = Math.round(y - h / 2);
		for (const [r, row] of rows.entries()) {
			for (let c = 0; c < w; c++) {
				const pixel = row[flip ? w - 1 - c : c];
				const i = left + c;
				const j = top + r;
				if (pixel === "." || i < 0 || j < 0 || i >= width || j >= height) {
					continue;
				}
				buffer[j * width + i] =
					pixel === "w" ? EYE_HIGHLIGHT : pixel === "p" ? HOLLOW : EYE;
				grow(box, i, j);
			}
		}
	}
};
