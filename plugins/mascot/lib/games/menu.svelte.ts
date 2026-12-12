// The games menu, drawn in Yap's pixels at a fixed size so it never changes
// shape with what it shows: a tab per form with a live portrait, and one for
// the games any form plays; the tab's games on the left; on the right the
// picked game, the form to play it as, and its all-time top ten. The hall
// of fame shows every game's board at once.
import type { FormId } from "../forms.ts";
import { INK } from "./art.ts";
import {
	FORM_NAMES,
	type GameInfo,
	gamesOf,
	TAB_NAMES,
	TABS,
	type Tab,
	tabOf,
} from "./catalog.svelte.ts";
import { drawText, LINE, measure, wrap } from "./font.svelte.ts";
import { panel } from "./panel.svelte.ts";
import { PORTRAIT } from "./portraits.svelte.ts";
import { ago, BOARD_SIZE, type Boards, board, type Entry } from "./scores.ts";

export const MENU_W = 480;
export const MENU_H = 300;

export type MenuView = {
	tab: Tab;
	pick: number;
	form: FormId;
	boards: Boards;
	// The run just played, to show where it placed.
	fresh: Entry | undefined;
	music: boolean;
	effects: boolean;
	now: Date;
};

const RANK = [INK.yellow, INK.silver, INK.bronze];
const TAB_Y = 38;
const TAB_W = 110;
const TAB_GAP = 6;
const BODY_Y = 82;

// Where a tab's portrait goes, for the live Yap drawn over the menu.
export const portraitAt = (tab: Tab): readonly [number, number] => [
	16 + TABS.indexOf(tab) * (TAB_W + TAB_GAP) + 4,
	TAB_Y + 4,
];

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

const hintWidth = (key: string, what: string) =>
	measure(key.toUpperCase()) + 10 + measure(what.toUpperCase());

// Key hints in a row ending at `right`.
const hintsRight = (
	c: CanvasRenderingContext2D,
	hints: readonly (readonly [string, string])[],
	right: number,
	y: number,
) => {
	let x = right;
	for (const [key, what] of [...hints].reverse()) {
		x -= hintWidth(key, what);
		keyHint(c, key, what, x, y);
		x -= 12;
	}
};

// The title and the sound and close keys, on both screens.
const drawHeader = (
	c: CanvasRenderingContext2D,
	title: string,
	color: string,
	view: MenuView,
	hall: boolean,
) => {
	c.clearRect(0, 0, MENU_W, MENU_H);
	panel(c, 4, 4, MENU_W - 8, MENU_H - 8, INK.blue);
	drawText(c, title, 16, 14, color, { scale: 2, shadow: INK.shadow });
	hintsRight(
		c,
		[
			["B", hall ? "back" : "hall of fame"],
			["N", view.music ? "music on" : "music off"],
			["V", view.effects ? "sounds on" : "sounds off"],
			["esc", "close"],
		],
		MENU_W - 16,
		18,
	);
};

const drawTabs = (c: CanvasRenderingContext2D, view: MenuView) => {
	for (const tab of TABS) {
		const [px, py] = portraitAt(tab);
		const x = px - 4;
		const on = tab === view.tab;
		panel(
			c,
			x,
			TAB_Y,
			TAB_W,
			36,
			on ? INK.blue : INK.edge,
			on ? INK.key : INK.panel,
		);
		c.fillStyle = INK.panel;
		c.fillRect(px, py, PORTRAIT, PORTRAIT);
		drawText(
			c,
			TAB_NAMES[tab].toUpperCase(),
			px + PORTRAIT + 6,
			py + 6,
			on ? INK.text : INK.soft,
		);
		const count = gamesOf(tab).length;
		drawText(
			c,
			count === 0 ? "SOON" : `${count} ${count === 1 ? "GAME" : "GAMES"}`,
			px + PORTRAIT + 6,
			py + 16,
			INK.muted,
		);
	}
};

const drawList = (c: CanvasRenderingContext2D, view: MenuView) => {
	for (const [i, game] of gamesOf(view.tab).entries()) {
		const y = BODY_Y + i * 52;
		const on = i === view.pick;
		panel(c, 16, y, 136, 46, on ? INK.blue : INK.edge);
		drawText(c, game.title, 24, y + 6, on ? INK.text : INK.soft);
		for (const [k, line] of wrap(game.line.toUpperCase(), 120)
			.slice(0, 2)
			.entries()) {
			drawText(c, line, 24, y + 17 + k * LINE, INK.muted);
		}
		const best = board(view.boards, game.id)[0]?.score;
		if (best !== undefined) drawText(c, `BEST ${best}`, 24, y + 35, INK.yellow);
	}
	const hints = [
		["←→ / HL", "form"],
		["↑↓ / JK", "game"],
		["enter", "play"],
	] as const;
	for (const [k, [key, what]] of hints.entries())
		keyHint(c, key, what, 18, 252 + k * 14);
};

// A board of runs: rank, score, the game's detail, when, and the form.
// Without `when`, the narrower board of the hall of fame.
export const drawBoard = (
	c: CanvasRenderingContext2D,
	game: GameInfo,
	entries: readonly Entry[],
	x: number,
	y: number,
	options: { fresh?: Entry | undefined; now?: Date; rows: number },
) => {
	const { now } = options;
	const columns = now === undefined ? [0, 16, 56, 134] : [0, 18, 62, 134, 210];
	const head =
		now === undefined
			? ["#", "SCORE", game.detail, "FORM"]
			: ["#", "SCORE", game.detail, "WHEN", "FORM"];
	for (const [k, label] of head.entries())
		drawText(c, label.toUpperCase(), x + (columns[k] ?? 0), y, INK.muted);
	if (entries.length === 0) {
		drawText(c, "NO SCORES YET.", x, y + 12, INK.muted);
		return;
	}
	for (const [k, entry] of entries.slice(0, options.rows).entries()) {
		const row = y + 12 + k * LINE;
		if (entry === options.fresh) {
			c.fillStyle = INK.fresh;
			c.fillRect(x - 4, row - 1, (columns.at(-1) ?? 0) + 76, LINE);
		}
		const cells = [
			String(k + 1),
			String(entry.score),
			entry.detail,
			...(now === undefined ? [] : [ago(entry.date, now)]),
			FORM_NAMES[entry.form],
		];
		for (const [i, cell] of cells.entries()) {
			const color =
				i === 0 ? (RANK[k] ?? INK.muted) : i === 1 ? INK.text : INK.soft;
			drawText(c, cell, x + (columns[i] ?? 0), row, color);
		}
	}
};

// The picked game: what it is, its keys, the form to play it as, and its
// board; or, for a form with no games yet, a word on that.
const drawDetail = (c: CanvasRenderingContext2D, view: MenuView) => {
	panel(c, 166, BODY_Y, 298, 208);
	const game = gamesOf(view.tab)[view.pick];
	if (game === undefined) {
		const name = TAB_NAMES[view.tab].toUpperCase();
		drawText(c, name, 178, BODY_Y + 8, INK.blue, {
			scale: 2,
			shadow: INK.shadow,
		});
		const text = `THE ${name}'S OWN GAMES ARE STILL TO COME. TILL THEN, PLAY AS THE ${name} IN THE GAMES ANY FORM CAN PLAY.`;
		for (const [k, line] of wrap(text, 276).entries())
			drawText(c, line, 178, BODY_Y + 30 + k * LINE, INK.soft);
		return;
	}
	drawText(c, game.title, 178, BODY_Y + 8, INK.blue, {
		scale: 2,
		shadow: INK.shadow,
	});
	keyHint(
		c,
		"enter",
		"play ▸",
		454 - hintWidth("enter", "play ▸"),
		BODY_Y + 12,
		INK.text,
	);
	for (const [k, line] of wrap(game.about.toUpperCase(), 276)
		.slice(0, 3)
		.entries()) {
		drawText(c, line, 178, BODY_Y + 28 + k * LINE, INK.soft);
	}
	let x = 178;
	let y = BODY_Y + 60;
	for (const [key, what] of game.keys) {
		if (x + hintWidth(key, what) > 456) {
			x = 178;
			y += 13;
		}
		x += keyHint(c, key, what, x, y) + 10;
	}
	if (tabOf(game) === "any") {
		y += 15;
		drawText(c, "PLAY AS", 178, y, INK.text);
		let fx = 226;
		for (const form of game.forms) {
			const label = FORM_NAMES[form].toUpperCase();
			const on = form === view.form;
			panel(
				c,
				fx,
				y - 2,
				measure(label) + 8,
				11,
				on ? INK.blue : INK.edge,
				on ? INK.key : INK.panel,
			);
			drawText(c, label, fx + 4, y, on ? INK.text : INK.muted);
			fx += measure(label) + 12;
		}
		keyHint(c, "F", "change", fx + 6, y);
	}
	drawBoard(c, game, board(view.boards, game.id), 178, y + 16, {
		fresh: view.fresh,
		now: view.now,
		rows: Math.min(BOARD_SIZE, Math.floor((BODY_Y + 206 - (y + 28)) / LINE)),
	});
};

export const drawMenu = (c: CanvasRenderingContext2D, view: MenuView) => {
	drawHeader(c, "YAP'S GAMES", INK.text, view, false);
	drawTabs(c, view);
	drawList(c, view);
	drawDetail(c, view);
};

// Every game's top ten, two to a row.
export const drawHall = (c: CanvasRenderingContext2D, view: MenuView) => {
	drawHeader(c, "HALL OF FAME", INK.yellow, view, true);
	const games = TABS.flatMap(gamesOf);
	const rows = Math.ceil(games.length / 2);
	const height = Math.floor((MENU_H - 52) / Math.max(1, rows)) - 6;
	for (const [i, game] of games.entries()) {
		const x = 16 + (i % 2) * 228;
		const y = 42 + Math.floor(i / 2) * (height + 6);
		panel(c, x, y, 220, height);
		drawText(c, game.title.toUpperCase(), x + 8, y + 7, INK.blue);
		drawText(
			c,
			TAB_NAMES[tabOf(game)].toUpperCase(),
			x + 212,
			y + 7,
			INK.muted,
			{
				align: "right",
			},
		);
		drawBoard(c, game, board(view.boards, game.id), x + 8, y + 22, {
			rows: Math.min(BOARD_SIZE, Math.floor((height - 36) / LINE)),
		});
	}
};
