import type { VimEscape } from "@yaa/contracts/settings";

// The escape chord: two keys typed in a row, in one field and within a
// time, that stand in for Escape (docs/spec/01-ui-layout-theming.md).
export type EscapeChordSetting = { chord: VimEscape; timeout: number };

export const createEscapeChord = () => {
	// The chord's first key, where and when it was typed.
	let waiting: { field: object; at: number } | undefined;
	return {
		// Takes a key typed in `field` at `at`, in milliseconds. True when it
		// is the chord's second key, typed in time after its first.
		typed(
			{ chord, timeout }: EscapeChordSetting,
			key: string,
			field: object,
			at: number,
		): boolean {
			const before = waiting;
			waiting = undefined;
			if (chord === "none") return false;
			if (
				before !== undefined &&
				before.field === field &&
				key === chord[1] &&
				at - before.at <= timeout
			) {
				return true;
			}
			if (key === chord[0]) waiting = { field, at };
			return false;
		},
		// Forgets the first key, as when a key went elsewhere in between.
		reset() {
			waiting = undefined;
		},
	};
};
