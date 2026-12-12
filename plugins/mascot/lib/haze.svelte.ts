// Draws the smoke and other clouds of Yap's antics over the window, on a
// canvas of art pixels the page scales up, so it is as blocky as Yap. A puff
// is a few rings, thinner outwards, and thins out as it spreads.
import type { Puff } from "./antics/mess.ts";
import { cssColour, SMOKE } from "./palette.ts";

const RINGS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3] as const;

export type Haze = {
	// Sizes the canvas to the window: `unit` CSS pixels to an art pixel.
	resize(width: number, height: number, unit: number): void;
	draw(puffs: readonly Puff[]): void;
};

export const createHaze = (element: HTMLCanvasElement): Haze => {
	const c = element.getContext("2d");
	if (c === null) throw new Error("No 2D canvas to draw Yap's smoke on");
	const smoke = cssColour(SMOKE);
	// Whether the last frame drew anything, so an empty one clears once.
	let drawn = false;

	return {
		resize(width, height, unit) {
			const columns = Math.ceil(width / unit);
			const rows = Math.ceil(height / unit);
			element.width = columns;
			element.height = rows;
			element.style.width = `${columns * unit}px`;
			element.style.height = `${rows * unit}px`;
			drawn = true;
		},
		draw(puffs) {
			if (puffs.length === 0 && !drawn) return;
			c.clearRect(0, 0, element.width, element.height);
			drawn = puffs.length > 0;
			for (const puff of puffs) {
				c.fillStyle = puff.tint === undefined ? smoke : cssColour(puff.tint);
				const left = 1 - puff.age / puff.life;
				// In fast, out slow.
				const thick = puff.thick * Math.min(1, puff.age * 4) * left;
				for (const ring of RINGS) {
					c.globalAlpha = thick * 0.3 * (1.1 - ring);
					c.beginPath();
					c.arc(
						Math.round(puff.x),
						Math.round(puff.y),
						Math.max(1, Math.round(puff.radius * ring)),
						0,
						Math.PI * 2,
					);
					c.fill();
				}
			}
			c.globalAlpha = 1;
		},
	};
};
