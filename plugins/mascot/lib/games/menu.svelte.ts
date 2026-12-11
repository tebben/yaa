// The games menu, drawn in Yap's pixels at a fixed size so it never changes
// shape with what it shows: the games on the left; on the right the picked
// game, the form to play it as, and its all-time top ten.
import type { FormId } from "../forms.ts";
import { INK } from "./art.ts";
import { FORM_NAMES, FORM_ORDER, type GameInfo } from "./catalog.svelte.ts";
import { drawText, LINE, measure, wrap } from "./font.svelte.ts";
import { panel } from "./panel.svelte.ts";
import { ago, BOARD_SIZE, type Entry } from "./scores.ts";

export const MENU_W = 480;
export const MENU_H = 300;

export type MenuView = {
	games: readonly GameInfo[];
	pick: number;
	form: FormId;
	board: readonly Entry[];
	// The run just played, to show where it placed.
	fresh: Entry | undefined;
	music: boolean;
	effects: boolean;
	now: Date;
};

const RANK = [INK.yellow, INK.silver, INK.bronze];

// A key cap with its label, then what it does; returns the width taken.
export const keyHint = (
	c: CanvasRenderingContext2D,
	key: string,
	what: string,
	x: number,
	y: number,
	color: string = INK.muted,
) => {
	const cap = measure(key.toUpperCase()) + 6;
	panel(c, x, y - 2, cap, 11, INK.muted, INK.key);
	drawText(c, key, x + 3, y, INK.text);
	drawText(c, what, x + cap + 4, y, color);
	return cap + 4 + measure(what.toUpperCase());
};

// Key hints in a row from the right edge at `right`.
const hintsRight = (
	c: CanvasRenderingContext2D,
	hints: readonly (readonly [string, string])[],
	right: number,
	y: number,
) => {
	let x = right;
	for (const [key, what] of [...hints].reverse()) {
		const width = measure(key.toUpperCase()) + 10 + measure(what.toUpperCase());
		x -= width;
		keyHint(c, key, what, x, y);
		x -= 12;
	}
};

const drawList = (
	c: CanvasRenderingContext2D,
	view: MenuView,
	best: number | undefined,
) => {
	for (const [i, game] of view.games.entries()) {
		const y = 42 + i * 52;
		const on = i === view.pick;
		panel(c, 16, y, 136, 46, on ? INK.blue : INK.edge);
		drawText(c, game.title, 24, y + 6, on ? INK.text : INK.soft);
		for (const [k, line] of wrap(game.line.toUpperCase(), 120)
			.slice(0, 2)
			.entries()) {
			drawText(c, line, 24, y + 17 + k * LINE, INK.muted);
		}
		if (on && best !== undefined)
			drawText(c, `BEST ${best}`, 24, y + 35, INK.yellow);
	}
};

const drawBoard = (
	c: CanvasRenderingContext2D,
	view: MenuView,
	game: GameInfo,
	y: number,
) => {
	drawText(c, "TOP 10 OF ALL TIME", 178, y, INK.text);
	const columns = [178, 196, 240, 290, 380];
	const head = ["#", "SCORE", game.detail, "WHEN", "FORM"];
	for (const [k, label] of head.entries())
		drawText(c, label, columns[k] ?? 0, y + 14, INK.muted);
	if (view.board.length === 0) {
		drawText(
			c,
			"NO SCORES YET: THE FIRST RUN SETS ONE.",
			178,
			y + 28,
			INK.muted,
		);
		return;
	}
	for (const [k, entry] of view.board.slice(0, BOARD_SIZE).entries()) {
		const row = y + 26 + k * LINE;
		if (entry === view.fresh) {
			c.fillStyle = INK.fresh;
			c.fillRect(174, row - 1, 286, LINE);
		}
		const cells = [
			String(k + 1),
			String(entry.score),
			entry.detail,
			ago(entry.date, view.now),
			FORM_NAMES[entry.form],
		];
		for (const [i, cell] of cells.entries()) {
			const color =
				i === 0 ? (RANK[k] ?? INK.muted) : i === 1 ? INK.text : INK.soft;
			drawText(c, cell, columns[i] ?? 0, row, color);
		}
	}
};

export const drawMenu = (c: CanvasRenderingContext2D, view: MenuView) => {
	c.clearRect(0, 0, MENU_W, MENU_H);
	panel(c, 4, 4, MENU_W - 8, MENU_H - 8, INK.blue);
	drawText(c, "YAP'S GAMES", 16, 14, INK.text, {
		scale: 2,
		shadow: INK.shadow,
	});
	hintsRight(
		c,
		[
			["N", view.music ? "music on" : "music off"],
			["V", view.effects ? "sounds on" : "sounds off"],
			["esc", "close"],
		],
		MENU_W - 16,
		18,
	);
	const game = view.games[view.pick];
	if (game === undefined) return;
	drawList(c, view, view.board[0]?.score);
	panel(c, 166, 42, 298, 248);
	drawText(c, game.title, 178, 50, INK.blue, { scale: 2, shadow: INK.shadow });
	const play = measure("ENTER") + 10 + measure("PLAY ▸");
	keyHint(c, "enter", "play ▸", 454 - play, 54, INK.text);
	for (const [k, line] of wrap(game.about.toUpperCase(), 276)
		.slice(0, 5)
		.entries()) {
		drawText(c, line, 178, 72 + k * LINE, INK.soft);
	}
	let x = 178;
	let y = 124;
	for (const [key, what] of game.keys) {
		const width = measure(key.toUpperCase()) + 10 + measure(what.toUpperCase());
		if (x + width > 456) {
			x = 178;
			y += 14;
		}
		x += keyHint(c, key, what, x, y) + 10;
	}
	drawText(c, "PLAY AS", 178, 156, INK.text);
	let fx = 226;
	for (const form of FORM_ORDER) {
		const label = FORM_NAMES[form].toUpperCase();
		const on = form === view.form;
		panel(
			c,
			fx,
			154,
			measure(label) + 8,
			11,
			on ? INK.blue : INK.edge,
			on ? INK.key : INK.panel,
		);
		drawText(c, label, fx + 4, 156, on ? INK.text : INK.muted);
		fx += measure(label) + 12;
	}
	keyHint(c, "← →", "change", fx + 6, 156);
	drawBoard(c, view, game, 172);
};
