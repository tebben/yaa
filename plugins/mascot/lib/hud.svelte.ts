// What shows in the window's corner while the player has Yap: its portrait,
// cut live from the canvases it is drawn on, its hearts, its form, and its
// special move, lit when it is ready, and under them the run's score, its
// combo with the time left to keep it going, level and the best score.
// Drawn in art pixels like Yap, but smaller.

import { FORMS } from "./forms.ts";
import { INK } from "./games/art.ts";
import { drawText, measure } from "./games/font.svelte.ts";
import { panel } from "./games/panel.svelte.ts";
import { clamp, type Rgb } from "./math.ts";
import { MAX_HEARTS, SPECIALS } from "./moves.ts";
import { cssColour } from "./palette.ts";
import { COMBO_TIME, multiplier } from "./play/playground.ts";
import type { Yap } from "./yap.ts";

export const HUD_W = 112;
export const HUD_H = 32;
// The row under the rest for the run's score, its combo, and the best score,
// over the combo's time running out.
const SCORE_H = 12;
const PORTRAIT = 26;
// How big the corner is drawn against Yap: smaller, so it keeps out of the
// way, in whole device pixels so it stays sharp.
const SIZE = 0.75;

// The run under way while the player has Yap.
export type Run = {
	score: number;
	level: number;
	best: number;
	combo: number;
	comboLeft: number;
};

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
	run: Run | undefined,
) => {
	const { scale, unit } = stage;
	const own = Math.max(1, Math.round(scale * SIZE));
	const height = run === undefined ? HUD_H : HUD_H + SCORE_H;
	if (canvas.width !== HUD_W * own || canvas.height !== height * own) {
		canvas.width = HUD_W * own;
		canvas.height = height * own;
		canvas.style.width = `${(HUD_W * own * unit) / scale}px`;
		canvas.style.height = `${(height * own * unit) / scale}px`;
	}
	const c = canvas.getContext("2d");
	if (c === null) return;
	c.setTransform(own, 0, 0, own, 0, 0);
	c.imageSmoothingEnabled = false;
	c.clearRect(0, 0, HUD_W, height);
	panel(c, 1, 1, HUD_W - 2, height - 2, cssColour(glow));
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
	if (run === undefined) return;
	const row = PORTRAIT + 6;
	drawText(c, `LV${run.level + 1}`, HUD_W - 4, 4, INK.soft, {
		align: "right",
	});
	drawText(c, String(run.score), 4, row, INK.yellow);
	drawText(c, `BEST ${run.best}`, HUD_W - 4, row, INK.muted, {
		align: "right",
	});
	if (run.combo === 0) return;
	const times = multiplier(run.combo);
	const after = 4 + measure(String(run.score)) + 3;
	drawText(c, `X${times}`, after, row, times > 1 ? INK.green : INK.muted);
	c.fillStyle = INK.green;
	c.fillRect(
		4,
		row + 8,
		Math.round((HUD_W - 8) * (run.comboLeft / COMBO_TIME)),
		1,
	);
};
