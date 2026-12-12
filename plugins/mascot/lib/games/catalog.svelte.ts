// The games Yap can play, in the order the menu lists them.
import type { FormId } from "../forms.ts";
import { Drip } from "./drip.svelte.ts";
import type { Game } from "./game.svelte.ts";
import type { Song } from "./sound.svelte.ts";
import { Tower } from "./tower.svelte.ts";
import { Warp } from "./warp.svelte.ts";

export type GameInfo = {
	id: string;
	title: string;
	// One line for the list, and what the game is about.
	line: string;
	about: string;
	// Keys and what they do, for the menu.
	keys: readonly (readonly [string, string])[];
	// What the board's second column is.
	detail: string;
	// The forms it can be played as, the first by default.
	forms: readonly FormId[];
	song: Song;
	start(seed: number, form: FormId): Game;
};

export const FORM_ORDER: readonly FormId[] = ["drop", "viking", "dino"];

export const GAMES: readonly GameInfo[] = [
	{
		id: "drip",
		title: "Drip",
		line: "Fall down a dark cave as the drop.",
		about:
			"Fall down an endless cave lit only by your curl. Slam through crystal floors, more points for each in a row; landing on rock or touching a wall ends the run of them. Orbs light the cave further. Keep off spikes and thorns, and ahead of the dark.",
		keys: [
			["← →", "steer"],
			["↓", "drop, slam"],
			["↑", "float"],
			["e", "whip"],
			["shift", "dash"],
			["esc", "pause"],
		],
		detail: "Depth",
		forms: ["drop"],
		song: "drip",
		start: (seed) => new Drip(seed),
	},
	{
		id: "tower",
		title: "Wall-jump tower",
		line: "Climb an endless tower as any form.",
		about:
			"Climb an open tower under the night sky, ahead of goo rising from below. Jump up through ledges, wall jump where there are none, and dash across. Boost pads throw you the way they point; ice keeps your speed; thorns hurt.",
		keys: [
			["← →", "move"],
			["↑", "jump"],
			["↑", "wall jump"],
			["shift", "dash"],
			["↓", "slam"],
			["e", "special"],
			["tab", "peek"],
			["esc", "pause"],
		],
		detail: "Height",
		forms: FORM_ORDER,
		song: "tower",
		start: (seed, form) => new Tower(seed, form),
	},
	{
		id: "warp",
		title: "Warp",
		line: "Ride a hoverboard down a warp tunnel.",
		about:
			"Ride down an endless tunnel ever faster. Jump, duck and steer past what rushes at you, and dash through crystal. Rings lead the way; each in a row chimes higher and fills the warp meter, and a full one throws you into hyperspace. Portals lead into new zones.",
		keys: [
			["← →", "steer"],
			["↑", "jump, twice"],
			["shift", "dash"],
			["↓", "slam"],
			["e", "special"],
			["esc", "pause"],
		],
		detail: "Distance",
		forms: FORM_ORDER,
		song: "warp",
		start: (seed, form) => new Warp(seed, form),
	},
];

export const FORM_NAMES: Readonly<Record<FormId, string>> = {
	drop: "Drop",
	viking: "Viking",
	dino: "Dino",
};

// The menu's tabs: a form's own games, and those any form can play.
export type Tab = FormId | "any";

export const TABS: readonly Tab[] = [...FORM_ORDER, "any"];

export const TAB_NAMES: Readonly<Record<Tab, string>> = {
	...FORM_NAMES,
	any: "Any form",
};

export const tabOf = (game: GameInfo): Tab => {
	const [only] = game.forms;
	return game.forms.length === 1 && only !== undefined ? only : "any";
};

export const gamesOf = (tab: Tab) =>
	GAMES.filter((game) => tabOf(game) === tab);
