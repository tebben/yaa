// Yap's eyes: hand-made pixel sprites per mood. "#" is the eye, "w" a white
// highlight and "." empty. A sprite is drawn for the left eye; the right one
// mirrors it where brows slant, and both mirror with the facing.
import type { Point } from "./math.ts";

export type Mood = "idle" | "happy" | "angry" | "sad" | "working" | "dizzy";

export type EyeLook = Mood | "blink";

export const EYES: Readonly<Record<EyeLook, readonly string[]>> = {
	idle: ["w##", "###", "###"],
	blink: ["...", "...", "###"],
	happy: [".#.", "#.#", "..."],
	angry: ["w..", "##.", "###"],
	sad: ["..w", ".##", "###"],
	working: ["...", "###", "###"],
	dizzy: ["#.#", ".#.", "#.#"],
};

const EYE_WIDTH = 3;

const MIRRORED: ReadonlySet<EyeLook> = new Set(["angry", "sad"]);

// The rows of one eye, the second of two mirrored where its brow slants.
export const eyeRows = (look: EyeLook, second: boolean): readonly string[] =>
	second && MIRRORED.has(look)
		? EYES[look].map((row) => [...row].reverse().join(""))
		: EYES[look];

// Where a form's eyes go: two eyes keep at least a pixel between them,
// whatever the form's spacing.
export const eyePlaces = (eyes: readonly Point[]): readonly Point[] => {
	const [left, right] = eyes;
	if (eyes.length !== 2 || left === undefined || right === undefined) {
		return eyes;
	}
	// With a little slack for decimals that do not add up exactly.
	if (Math.abs(right[0] - left[0]) >= EYE_WIDTH + 1 - 1e-6) return eyes;
	const middle = (left[0] + right[0]) / 2;
	const half = (EYE_WIDTH + 1) / 2;
	return [
		[middle - half, left[1]],
		[middle + half, right[1]],
	];
};
