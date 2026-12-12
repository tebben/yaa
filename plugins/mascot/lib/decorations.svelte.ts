// Draws what grows on the panels' tops and the ground along the floor in
// Yap's form, on a canvas of art pixels the page scales up. When the player takes Yap or changes its form the
// decorations grow out from where it is, and a slam makes what lies on a panel
// hop.
import {
	DECOR_INSET,
	decorate,
	ground,
	growth,
	hop,
	type Put,
	snowfall,
} from "./decor.ts";
import type { FormId } from "./forms.ts";
import type { Rgb } from "./math.ts";
import { cssColour } from "./palette.ts";
import type { Yap } from "./yap.ts";

export type Decorations = {
	// Sizes the canvas to the window: `unit` CSS pixels to an art pixel.
	resize(width: number, height: number, unit: number): void;
	draw(yap: Yap, glow: Rgb): void;
};

export const createDecorations = (element: HTMLCanvasElement): Decorations => {
	const c = element.getContext("2d");
	if (c === null) throw new Error("No 2D canvas to decorate the panels on");
	// The form shown, and where and when it started growing.
	let theme: { form: FormId; x: number; since: number } | undefined;

	const put: Put = (x, y, colour) => {
		c.fillStyle = colour;
		c.fillRect(x, y, 1, 1);
	};

	return {
		resize(width, height, unit) {
			const columns = Math.ceil(width / unit);
			const rows = Math.ceil(height / unit);
			element.width = columns;
			element.height = rows;
			element.style.width = `${columns * unit}px`;
			element.style.height = `${rows * unit}px`;
		},
		draw(yap, glow) {
			if (theme?.form !== yap.form)
				theme = { form: yap.form, x: yap.mover.x, since: yap.t };
			const { world, t } = yap;
			c.clearRect(0, 0, element.width, element.height);
			const shown = growth(theme.x, t - theme.since);
			const slams = yap.rings.filter((ring) => ring.flat);
			const tone = cssColour(glow);
			// What lies on a surface hops; what hangs from it stays.
			const onTop =
				(y: number): Put =>
				(x, py, colour) =>
					put(x, py <= y ? py - hop(slams, x, y) : py, colour);
			for (const platform of world.platforms) {
				if (platform.moving === true) continue;
				const y = platform.y;
				decorate(theme.form, {
					put: onTop(y),
					x1: platform.x1 + DECOR_INSET,
					x2: platform.x2 - DECOR_INSET,
					y,
					// Where the panel is, so other panels moving leave it as it was.
					seed: Math.round(platform.x1) * 977 + y * 13,
					t,
					shown,
					tone,
				});
			}
			ground(theme.form, {
				put: onTop(world.floor),
				x1: 0,
				x2: world.width,
				y: world.floor,
				seed: 4243,
				t,
				shown,
				tone,
			});
			if (theme.form === "viking") snowfall(put, world.width, world.floor, t);
		},
	};
};
