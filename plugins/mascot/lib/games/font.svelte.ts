// Text in Yap's pixel font on the games' canvases: measured, wrapped and
// drawn.
import { advance, glyph } from "../glyphs.ts";

// A line's height, glyph and gap, in font pixels.
export const LINE = 9;

// How wide text is, in font pixels.
export const measure = (text: string) =>
	Math.max(0, [...text].reduce((width, char) => width + advance(char), 0) - 1);

// Breaks text into lines no wider than `width` font pixels.
export const wrap = (text: string, width: number) => {
	const lines: string[] = [];
	let line = "";
	for (const word of text.split(" ")) {
		const next = line === "" ? word : `${line} ${word}`;
		if (line !== "" && measure(next) > width) {
			lines.push(line);
			line = word;
		} else {
			line = next;
		}
	}
	lines.push(line);
	return lines;
};

export type TextOptions = {
	// Canvas pixels to a font pixel.
	scale?: number;
	// A shadow a font pixel down.
	shadow?: string;
	align?: "left" | "center" | "right";
};

// Draws text with its top at y, from x as aligned.
export const drawText = (
	c: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	color: string,
	options: TextOptions = {},
) => {
	const scale = options.scale ?? 1;
	const width = measure(text) * scale;
	const left = Math.round(
		options.align === "center"
			? x - width / 2
			: options.align === "right"
				? x - width
				: x,
	);
	const top = Math.round(y);
	const layers: (readonly [string, number])[] =
		options.shadow === undefined
			? [[color, 0]]
			: [
					[options.shadow, scale],
					[color, 0],
				];
	for (const [fill, offset] of layers) {
		c.fillStyle = fill;
		let cx = left;
		for (const char of text) {
			for (const [j, row] of glyph(char).entries()) {
				for (let i = 0; i < row.length; i++) {
					if (row[i] === "#") {
						c.fillRect(cx + i * scale, top + j * scale + offset, scale, scale);
					}
				}
			}
			cx += advance(char) * scale;
		}
	}
};
