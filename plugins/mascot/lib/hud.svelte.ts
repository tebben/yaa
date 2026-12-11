// What shows in the window's corner while the player has Yap: its portrait,
// cut live from the canvases it is drawn on, its hearts, its form, and its
// special move, lit when it is ready. Drawn in art pixels like Yap.

import { FORMS } from "./forms.ts";
import { INK } from "./games/art.ts";
import { drawText } from "./games/font.svelte.ts";
import { panel } from "./games/panel.svelte.ts";
import { clamp, type Rgb } from "./math.ts";
import { MAX_HEARTS, SPECIALS } from "./moves.ts";
import { cssColour } from "./palette.ts";
import type { Yap } from "./yap.ts";

export const HUD_W = 112;
export const HUD_H = 32;
const PORTRAIT = 26;

// The canvases Yap is drawn on, with `unit` CSS pixels and `scale` device
// pixels to an art pixel.
export type Stage = {
	sprite: HTMLCanvasElement;
	light: HTMLCanvasElement;
	unit: number;
	scale: number;
};

export const drawHud = (
	canvas: HTMLCanvasElement,
	stage: Stage,
	yap: Yap,
	glow: Rgb,
) => {
	const { scale, unit } = stage;
	if (canvas.width !== HUD_W * scale) {
		canvas.width = HUD_W * scale;
		canvas.height = HUD_H * scale;
		canvas.style.width = `${HUD_W * unit}px`;
		canvas.style.height = `${HUD_H * unit}px`;
	}
	const c = canvas.getContext("2d");
	if (c === null) return;
	c.setTransform(scale, 0, 0, scale, 0, 0);
	c.imageSmoothingEnabled = false;
	c.clearRect(0, 0, HUD_W, HUD_H);
	panel(c, 1, 1, HUD_W - 2, HUD_H - 2, cssColour(glow));
	c.fillStyle = INK.key;
	c.fillRect(3, 3, PORTRAIT, PORTRAIT);
	// The face, wherever the form keeps it.
	const [cx, cy] = yap.place(yap.form === "dino" ? [7, -13] : [1, -11]);
	// Kept on the canvas, so Yap at the window's edge is still in it.
	const crop = (centre: number, size: number) =>
		clamp(Math.round(centre - PORTRAIT / 2), 0, size / scale - PORTRAIT) *
		scale;
	const sx = crop(cx, stage.sprite.width);
	const sy = crop(cy, stage.sprite.height);
	const span = PORTRAIT * scale;
	c.drawImage(stage.sprite, sx, sy, span, span, 3, 3, PORTRAIT, PORTRAIT);
	c.globalCompositeOperation = "screen";
	c.drawImage(stage.light, sx, sy, span, span, 3, 3, PORTRAIT, PORTRAIT);
	c.globalCompositeOperation = "source-over";
	const left = PORTRAIT + 7;
	drawText(c, FORMS[yap.form].label.toUpperCase(), left, 4, INK.text);
	if (yap.fainted > 0) {
		drawText(c, "FAINTED", left, 12, INK.red);
	} else {
		for (let k = 0; k < MAX_HEARTS; k++) {
			drawText(c, "♥", left + k * 7, 12, k < yap.hearts ? INK.red : INK.lost);
		}
	}
	const ready = yap.ready();
	c.fillStyle = ready ? INK.yellow : INK.lost;
	c.fillRect(left, 21, 7, 9);
	drawText(c, "E", left + 1, 22, ready ? INK.shadow : INK.muted);
	drawText(
		c,
		SPECIALS[yap.form].toUpperCase(),
		left + 10,
		22,
		ready ? INK.yellow : INK.muted,
	);
};
