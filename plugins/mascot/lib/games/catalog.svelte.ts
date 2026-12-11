// The games Yap can play, in the order the menu lists them.
import type { FormId } from "../forms.ts";
import type { Game } from "./game.svelte.ts";
import type { Song } from "./sound.svelte.ts";
import { Tower } from "./tower.svelte.ts";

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
	song: Song;
	start(seed: number, form: FormId): Game;
};

export const GAMES: readonly GameInfo[] = [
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
			["tab", "peek"],
			["esc", "pause"],
		],
		detail: "Height",
		song: "tower",
		start: (seed, form) => new Tower(seed, form),
	},
];

export const FORM_ORDER: readonly FormId[] = ["drop", "viking", "dino"];

export const FORM_NAMES: Readonly<Record<FormId, string>> = {
	drop: "Drop",
	viking: "Viking",
	dino: "Dino",
};
