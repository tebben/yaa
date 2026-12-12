// Text in Yap's pixel font as boxes, for signs, screens and tickers: drawn
// with a material through `Draw` in form space, or as polygons in the world.
// Lines split at "\n".
import { advance, glyph } from "../glyphs.ts";
import type { Point } from "../math.ts";
import { box } from "../shapes.ts";

// A glyph is 7 font pixels tall; lines are a pixel apart.
const LINE = 8;

// How wide and tall text is, `size` art pixels to a font pixel.
export const textSize = (text: string, size = 1) => {
	const lines = text.split("\n");
	const width = Math.max(
		...lines.map((line) =>
			Math.max(0, [...line].reduce((w, char) => w + advance(char), 0) - 1),
		),
	);
	return { width: width * size, height: (lines.length * LINE - 1) * size };
};

// The lit pixels of `text` centred on `at`, each line centred too.
// `facing` -1 lays it out mirrored, so text drawn in the form space of a Yap
// facing left reads left to right in the world.
export const lettering = (
	text: string,
	at: Point,
	size = 1,
	facing: 1 | -1 = 1,
): Point[][] => {
	const boxes: Point[][] = [];
	const lines = text.split("\n");
	const top = at[1] - textSize(text, size).height / 2;
	for (const [row, line] of lines.entries()) {
		let u = -textSize(line, size).width / 2;
		const y = top + row * LINE * size;
		for (const char of line) {
			for (const [j, cells] of glyph(char).entries())
				for (const [i, cell] of [...cells].entries()) {
					if (cell !== "#") continue;
					const a = at[0] + facing * (u + i * size);
					const b = at[0] + facing * (u + (i + 1) * size);
					boxes.push(
						box(
							Math.min(a, b),
							y + j * size,
							Math.max(a, b),
							y + (j + 1) * size,
						),
					);
				}
			u += advance(char) * size;
		}
	}
	return boxes;
};
