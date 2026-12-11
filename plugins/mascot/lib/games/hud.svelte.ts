// What is drawn over a game: hearts and the game's numbers on the walls
// either side of the shaft, the seed and the best score, points won, and the
// banners for starting, pausing and the end.

import { INK } from "./art.ts";
import { FIELD_H, FIELD_W, type Line, SHAFT_W, SHAFT_X } from "./field.ts";
import { drawText, measure } from "./font.svelte.ts";
import type { Game } from "./game.svelte.ts";
import { panel } from "./panel.svelte.ts";

export type HudView = {
	title: string;
	best: number | undefined;
	paused: boolean;
	peek: boolean;
	music: boolean;
	effects: boolean;
	// Where the ended run placed on the board, 0 for the best.
	place: number | undefined;
};

const shadow = { shadow: INK.shadow } as const;

// A banner over the shaft: a title and lines of what and a value.
const banner = (
	c: CanvasRenderingContext2D,
	title: string,
	lines: readonly Line[],
) => {
	const width =
		Math.max(
			measure(title.toUpperCase()) * 2,
			...lines.map(([a, b]) => measure(a) + measure(b) + 10),
		) + 16;
	const height = 30 + lines.length * 10;
	const x = Math.round(SHAFT_X + SHAFT_W / 2 - width / 2);
	const y = Math.round(FIELD_H / 2 - height / 2);
	panel(c, x, y, width, height);
	drawText(c, title, x + width / 2, y + 7, INK.blue, {
		scale: 2,
		align: "center",
		...shadow,
	});
	for (const [k, [what, value, tone]] of lines.entries()) {
		const ly = y + 28 + k * 10;
		drawText(c, what, x + 8, ly, tone ?? INK.text);
		drawText(c, value, x + width - 8, ly, INK.soft, { align: "right" });
	}
};

export const drawHud = (
	c: CanvasRenderingContext2D,
	game: Game,
	view: HudView,
) => {
	c.clearRect(0, 0, FIELD_W, FIELD_H);
	for (let k = 0; k < game.maxHearts; k++) {
		drawText(
			c,
			"♥",
			4 + k * 7,
			5,
			k < game.hearts ? INK.red : INK.lost,
			shadow,
		);
	}
	for (const [i, [label, value, color]] of game.hud().entries()) {
		drawText(c, label, 4, 18 + i * 23, INK.muted, shadow);
		drawText(c, value, 4, 27 + i * 23, color, shadow);
	}
	const right = FIELD_W - 4;
	drawText(c, "RUN", right, 5, INK.muted, { align: "right", ...shadow });
	drawText(c, `#${game.seed}`, right, 14, INK.soft, {
		align: "right",
		...shadow,
	});
	if (view.best !== undefined) {
		drawText(c, "BEST", right, 28, INK.muted, { align: "right", ...shadow });
		drawText(c, String(view.best), right, 37, INK.yellow, {
			align: "right",
			...shadow,
		});
	}
	for (const pop of game.pops) {
		const age = game.t - pop.t;
		drawText(
			c,
			pop.text,
			SHAFT_X + pop.x,
			pop.y - game.cam - age * 14,
			INK.green,
			{
				align: "center",
				...shadow,
			},
		);
	}
	if (view.peek) return;
	if (view.paused) {
		banner(c, "Paused", [
			["ESC", "RESUME"],
			["R", "RESTART"],
			["M", "MENU"],
			["N", view.music ? "MUSIC ON" : "MUSIC OFF"],
			["V", view.effects ? "SOUNDS ON" : "SOUNDS OFF"],
			["Q", "BACK TO YAA"],
		]);
	} else if (game.state === "ready") {
		banner(c, view.title, game.ready());
	} else if (game.state === "over" && game.overFor > 0.9) {
		const placed: readonly Line[] =
			view.place === 0
				? [["NEW BEST!", "", INK.green]]
				: view.place !== undefined
					? [[`#${view.place + 1} ALL TIME`, "", INK.green]]
					: [];
		banner(c, "Splat!", [
			[game.reason.toUpperCase(), "", INK.muted],
			...game.stats(),
			["SCORE", String(game.score), INK.yellow],
			...placed,
			["ENTER", "AGAIN"],
			["M", "MENU"],
			["ESC", "BACK TO YAA"],
		]);
	}
};
