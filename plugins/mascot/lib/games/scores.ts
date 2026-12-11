// The best runs of each game, all time, kept in the plugin's storage so they
// survive restarts. Only the top ten of a game are kept.
import * as z from "zod";

export const BOARD_SIZE = 10;

const entry = z.object({
	score: z.number(),
	// What the board shows beside the score, such as "212 m".
	detail: z.string(),
	// When, as an ISO date.
	date: z.string(),
	seed: z.number(),
	form: z.enum(["drop", "dino", "viking"]),
});

export type Entry = z.infer<typeof entry>;

const boards = z.record(z.string(), z.array(entry));

export type Boards = z.infer<typeof boards>;

// The boards as stored; nothing stored yet is no scores.
export const readBoards = (stored: unknown): Boards =>
	stored === undefined ? {} : boards.parse(stored);

// A game's board, best first; an equal score keeps the earlier run above.
export const board = (all: Boards, game: string): readonly Entry[] =>
	all[game] ?? [];

// The boards with `run` added to `game`'s, and where it placed, 0 for the
// best; undefined if it did not make the top ten.
export const addRun = (all: Boards, game: string, run: Entry) => {
	const ranked = [...board(all, game), run].sort((a, b) => b.score - a.score);
	const place = ranked.indexOf(run);
	return {
		boards: { ...all, [game]: ranked.slice(0, BOARD_SIZE) },
		place: place < BOARD_SIZE ? place : undefined,
	};
};

// How long ago a run was, short: the time today, then "yesterday", then days.
export const ago = (date: string, now: Date) => {
	const then = new Date(date);
	if (then.toDateString() === now.toDateString()) {
		return then.toTimeString().slice(0, 5);
	}
	const midnight = new Date(now);
	midnight.setHours(0, 0, 0, 0);
	const days = Math.ceil((midnight.getTime() - then.getTime()) / 86400000);
	return days <= 1 ? "yesterday" : `${days} days ago`;
};
