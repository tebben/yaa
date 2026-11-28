// Which tabs a strip too narrow for all of them shows: it starts on a whole
// tab, the first, so none is ever cut off at its start. `widths` are the
// tabs' widths in order and `room` is the width that shows them.

// A pixel of rounding does not make a tab cut off.
const SLACK = 1;

// Where the tab at `index` starts, and for the count of tabs, where the last
// one ends.
export const tabStart = (widths: readonly number[], index: number): number =>
	widths.slice(0, index).reduce((sum, width) => sum + width, 0);

const fits = (
	widths: readonly number[],
	room: number,
	first: number,
	last: number,
) => tabStart(widths, last + 1) - tabStart(widths, first) <= room + SLACK;

// The first tab that shows `index` whole at the end of the strip, or `index`
// itself when it is wider than the strip.
const endingAt = (
	widths: readonly number[],
	room: number,
	index: number,
): number => {
	let first = index;
	while (first > 0 && fits(widths, room, first - 1, index)) first -= 1;
	return first;
};

// The furthest the strip goes: the last tab at its end.
const lastFirst = (widths: readonly number[], room: number) =>
	endingAt(widths, room, Math.max(widths.length - 1, 0));

// The first tab to show so that the one at `index` is in sight, moving as
// little as possible from `first`. Without an index, `first`, brought back
// where tabs have gone from the end.
export const revealTab = (
	widths: readonly number[],
	room: number,
	first: number,
	index: number | undefined,
): number => {
	const kept = Math.min(first, lastFirst(widths, room));
	if (index === undefined) return kept;
	if (index < kept) return index;
	return fits(widths, room, kept, index) ? kept : endingAt(widths, room, index);
};

// How many tabs are not wholly in sight on each side.
export const hiddenTabs = (
	widths: readonly number[],
	room: number,
	first: number,
): { before: number; after: number } => ({
	before: first,
	after: widths.filter(
		(_, index) => index > first && !fits(widths, room, first, index),
	).length,
});

// The first tab one stripful on, or back.
export const pageTabs = (
	widths: readonly number[],
	room: number,
	first: number,
	step: 1 | -1,
): number => {
	if (step === -1) {
		return first === 0 ? 0 : endingAt(widths, room, first - 1);
	}
	const next = widths.length - hiddenTabs(widths, room, first).after;
	return Math.min(Math.max(next, first + 1), lastFirst(widths, room));
};

// The room to leave after the last tab so the strip can start on a whole tab
// at its furthest too.
export const endSpace = (widths: readonly number[], room: number): number =>
	Math.max(
		tabStart(widths, lastFirst(widths, room)) +
			room -
			tabStart(widths, widths.length),
		0,
	);
