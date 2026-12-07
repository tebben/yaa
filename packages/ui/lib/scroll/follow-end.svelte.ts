import { tick, untrack } from "svelte";

// How close to the end, in pixels, still counts as at the end.
const SLACK = 24;
// The share of the viewport one page step scrolls.
const PAGE = 0.8;

// What followEnd needs of a virtual list, such as virtua's VListHandle.
export type ScrollList = {
	scrollToIndex(index: number, options: { align: "start" | "end" }): void;
	scrollBy(offset: number): void;
	getViewportSize(): number;
	getScrollSize(): number;
};

// Keeps a virtual list at its end as items arrive and grow, until it is
// scrolled away from there. Call while the component sets up.
export const followEnd = (
	list: () => ScrollList | undefined,
	items: () => readonly unknown[],
) => {
	let atStart = $state(true);
	let atEnd = $state(true);
	let unseen = $state(false);
	let previous: readonly unknown[] | undefined;
	// Where the last scroll left the list.
	let at = 0;
	const judge = () => {
		const shown = list();
		if (shown === undefined) return;
		const scrollSize = shown.getScrollSize();
		const viewport = shown.getViewportSize();
		atStart = at <= SLACK || scrollSize <= viewport + SLACK;
		atEnd = at + viewport >= scrollSize - SLACK;
		if (atEnd) unseen = false;
	};
	const toEnd = () => {
		const last = items().length - 1;
		if (atEnd && last >= 0) {
			const shown = list();
			shown?.scrollToIndex(last, { align: "end" });
			if (shown !== undefined) {
				atStart = shown.getScrollSize() <= shown.getViewportSize() + SLACK;
			}
		}
	};
	$effect(() => {
		const current = items();
		list();
		if (previous !== undefined && previous !== current && !untrack(() => atEnd))
			unseen = true;
		previous = current;
		// After the list has the new items.
		void tick().then(toEnd);
	});
	return {
		get atStart() {
			return atStart;
		},
		get atEnd() {
			return atEnd;
		},
		get unseen() {
			return unseen;
		},
		scrollToStart() {
			atStart = true;
			const shown = list();
			atEnd =
				shown === undefined ||
				shown.getScrollSize() <= shown.getViewportSize() + SLACK;
			shown?.scrollToIndex(0, { align: "start" });
		},
		scrollToEnd() {
			atEnd = true;
			unseen = false;
			toEnd();
		},
		// The list's or its items' sizes changed. A viewport that grew moves the
		// scroll position before the list knows its new size, so a scroll away
		// from the end is judged again.
		resized() {
			if (!atEnd) judge();
			toEnd();
		},
		scrolled(offset: number) {
			at = offset;
			judge();
		},
		page(pages: number) {
			const shown = list();
			shown?.scrollBy(pages * PAGE * shown.getViewportSize());
		},
		halfPage(direction: 1 | -1) {
			const shown = list();
			shown?.scrollBy(direction * 0.5 * shown.getViewportSize());
		},
		scrollLines(lines: number) {
			list()?.scrollBy(lines * 24);
		},
	};
};
