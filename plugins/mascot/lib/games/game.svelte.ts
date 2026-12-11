// The shape of a game the arena runs and draws.
import type { Input } from "../controller.ts";
import type { Yap } from "../yap.ts";
import type { GameState, Line, Pop } from "./field.ts";
import type { Effect } from "./sound.svelte.ts";

export type Game = {
	readonly yap: Yap;
	readonly seed: number;
	readonly state: GameState;
	// Seconds since the game began.
	readonly t: number;
	// How far the view has moved down the world, in art pixels.
	readonly cam: number;
	readonly hearts: number;
	readonly maxHearts: number;
	// Seconds Yap cannot be hurt again.
	readonly invuln: number;
	// Seconds since the game ended, and why it did.
	readonly overFor: number;
	readonly reason: string;
	readonly pops: readonly Pop[];
	readonly score: number;
	// What the board shows beside the score, such as the height.
	detail(): string;
	// The game's own numbers under the hearts: a label, a value, a colour.
	hud(): readonly (readonly [string, string, string])[];
	// How to begin, and how it went.
	ready(): readonly Line[];
	stats(): readonly Line[];
	update(dt: number, input: Input, sound: (effect: Effect) => void): void;
	drawWorld(c: CanvasRenderingContext2D): void;
	drawGlow(c: CanvasRenderingContext2D): void;
};
