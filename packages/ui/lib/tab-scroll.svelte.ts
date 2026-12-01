import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import {
	endSpace,
	hiddenTabs,
	pageTabs,
	revealTab,
	tabStart,
} from "./tab-window.ts";

// How far the wheel turns for one tab, in pixels.
const WHEEL_STEP = 40;

// Keeps a strip's tabs where they can be seen. A strip of one line too narrow
// for its tabs moves by whole tabs, by its pager and the wheel; one that
// wraps scrolls once its rows pass the height it may take. Either way another
// tab becoming the active one, or the strip changing size, brings the active
// tab into sight; any other change leaves it where it was. Call while the
// component sets up.
export const createTabScroll = (
	activeId: () => string | undefined,
	wrap: () => boolean,
) => {
	let overflow = $state(false);
	let hidden = $state.raw({ before: 0, after: 0 });
	// The strip's list, while it is on screen.
	let list: HTMLElement | undefined;
	let first = 0;
	let size = "";
	let turned = 0;

	const tabsIn = (element: HTMLElement) => [
		...element.querySelectorAll<HTMLElement>(":scope > .yaa-tab"),
	];

	// Lays the strip out, moved to what `move` picks from the first tab.
	const place = (
		move: (widths: readonly number[], room: number) => number = (
			widths,
			room,
		) => revealTab(widths, room, first, undefined),
	) => {
		const strip = list?.parentElement;
		if (list === undefined || !strip) return;
		const widths = tabsIn(list).map((tab) => tab.getBoundingClientRect().width);
		// What the strip has for tabs and the pager, so showing the pager does
		// not change the answer.
		const after = strip.querySelector<HTMLElement>(":scope > .after");
		const available = strip.clientWidth - (after?.offsetWidth ?? 0);
		overflow = !wrap() && tabStart(widths, widths.length) > available + 1;
		const room = list.clientWidth;
		first = overflow ? move(widths, room) : 0;
		hidden = overflow
			? hiddenTabs(widths, room, first)
			: { before: 0, after: 0 };
		list.style.setProperty(
			"--yaa-tab-end",
			`${overflow ? endSpace(widths, room) : 0}px`,
		);
		list.scrollLeft = tabStart(widths, first);
	};

	const reveal = (tab: HTMLElement) => {
		if (list === undefined) return;
		const index = tabsIn(list).indexOf(tab);
		place((widths, room) => revealTab(widths, room, first, index));
		if (!wrap()) return;
		// The list alone scrolls: scrollIntoView would move the grid's boxes
		// around it too.
		const box = list.getBoundingClientRect();
		const { top, bottom } = tab.getBoundingClientRect();
		list.scrollTop += Math.min(top - box.top, Math.max(bottom - box.bottom, 0));
	};

	const revealActive = () => {
		const active = list?.querySelector<HTMLElement>(":scope > .active");
		if (active) reveal(active);
		else place();
	};

	// Only when another tab becomes the active one, or wrapping changes.
	const active = $derived(activeId());
	$effect(() => {
		void active;
		wrap();
		untrack(revealActive);
	});

	return {
		get overflow() {
			return overflow;
		},
		// The tabs not wholly in sight on each side.
		get hidden() {
			return hidden;
		},
		page(step: 1 | -1) {
			place((widths, room) => pageTabs(widths, room, first, step));
		},
		attach: ((element: HTMLElement) => {
			list = element;
			const resize = new ResizeObserver(() => {
				const next = `${element.clientWidth} ${element.clientHeight}`;
				const resized = next !== size;
				size = next;
				if (resized) revealActive();
				else place();
			});
			// The strip's width, the list's and each tab's.
			const watch = () => {
				resize.disconnect();
				for (const target of [
					element,
					element.parentElement,
					...tabsIn(element),
				]) {
					if (target) resize.observe(target);
				}
			};
			const mutations = new MutationObserver(() => {
				watch();
				place();
			});
			mutations.observe(element, { childList: true });
			watch();

			const wheel = (event: WheelEvent) => {
				if (!overflow) return;
				event.preventDefault();
				turned +=
					Math.abs(event.deltaX) > Math.abs(event.deltaY)
						? event.deltaX
						: event.deltaY;
				if (Math.abs(turned) < WHEEL_STEP) return;
				const step = turned > 0 ? 1 : -1;
				turned = 0;
				place((widths, room) =>
					revealTab(widths, room, Math.max(first + step, 0), undefined),
				);
			};
			// Clicking a tab selects it via `onclick`, whose active-tab effect reveals
			// it afterward; scrolling during `pointerdown` would slide the button out
			// from under the pointer before `click` fires.
			let pointing = false;
			const startPointer = () => {
				pointing = true;
			};
			const endPointer = () => {
				pointing = false;
			};
			// A tab that gets keyboard or programmatic focus is brought into sight.
			const focused = (event: FocusEvent) => {
				if (pointing || !(event.target instanceof Element)) return;
				const tab = event.target.closest<HTMLElement>(".yaa-tab");
				if (tab) reveal(tab);
			};
			element.addEventListener("wheel", wheel, { passive: false });
			element.addEventListener("pointerdown", startPointer);
			window.addEventListener("pointerup", endPointer);
			window.addEventListener("pointercancel", endPointer);
			element.addEventListener("focusin", focused);
			return () => {
				resize.disconnect();
				mutations.disconnect();
				element.removeEventListener("wheel", wheel);
				element.removeEventListener("pointerdown", startPointer);
				window.removeEventListener("pointerup", endPointer);
				window.removeEventListener("pointercancel", endPointer);
				element.removeEventListener("focusin", focused);
				list = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
	};
};
