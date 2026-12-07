import type { Attachment } from "svelte/attachments";
import { focusableItems } from "./focus-memory.ts";
import {
	groupRows,
	jumpEdge,
	type NavNode,
	type NavRect,
	type NavRow,
	stepHalfPage,
	stepHorizontal,
	stepVertical,
} from "./spatial-nav.ts";
import { arrive } from "./text-field.ts";

export type NavAction =
	| "next"
	| "previous"
	| "left"
	| "right"
	| "first"
	| "last"
	| "halfPageDown"
	| "halfPageUp";

// One step for line-based reading scroll (`j` / `k`).
const LINE_STEP = 48;
// Sub-pixel tolerance at scroll boundaries.
const EDGE_SLACK = 2;
const FALLBACK_VIEWPORT = 400;

export const navPrimary: Attachment<HTMLElement> = (element) => {
	element.setAttribute("data-nav-primary", "");
	return () => element.removeAttribute("data-nav-primary");
};

export const navScroll: Attachment<HTMLElement> = (element) => {
	element.setAttribute("data-nav-scroll", "");
	element.tabIndex = -1;
	return () => element.removeAttribute("data-nav-scroll");
};

export const navColumn: Attachment<HTMLElement> = (element) => {
	element.setAttribute("data-nav-column", "");
	return () => element.removeAttribute("data-nav-column");
};

export const navRow: Attachment<HTMLElement> = (element) => {
	element.setAttribute("data-nav-row", "");
	return () => element.removeAttribute("data-nav-row");
};

const isAvailable = (element: HTMLElement) =>
	!element.matches(":disabled, [aria-disabled='true']") &&
	element.checkVisibility({ visibilityProperty: true });

const canScrollDown = (element: HTMLElement) =>
	element.scrollTop + element.clientHeight < element.scrollHeight - EDGE_SLACK;

const canScrollUp = (element: HTMLElement) => element.scrollTop > EDGE_SLACK;

const isScrollableY = (element: HTMLElement) => {
	if (element.scrollHeight <= element.clientHeight + EDGE_SLACK) return false;
	const { overflowY } = getComputedStyle(element);
	return (
		overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay"
	);
};

const effectiveRect = (element: HTMLElement): NavRect | undefined => {
	let rect = element.getBoundingClientRect();
	if (rect.width === 0 && rect.height === 0) {
		const fallback = element.closest<HTMLElement>("li, [data-nav-row]");
		if (fallback !== null) rect = fallback.getBoundingClientRect();
	}
	if (rect.width === 0 && rect.height === 0) return undefined;
	return {
		left: rect.left,
		top: rect.top,
		right: rect.right,
		bottom: rect.bottom,
	};
};

type Collected = {
	items: HTMLElement[];
	nodes: NavNode[];
	activeIndex: number;
};

const collectItems = (
	container: HTMLElement,
	scrollEl: HTMLElement | undefined,
): Collected => {
	const raw = new Set<HTMLElement>([
		...focusableItems(container),
		...container.querySelectorAll<HTMLElement>(
			"[data-toggle-group-item]:not(:disabled)",
		),
	]);
	const ordered = [...raw].sort((a, b) =>
		a === b
			? 0
			: a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
				? -1
				: 1,
	);
	const columnIds = new WeakMap<Element, number>();
	const rowIds = new WeakMap<Element, number>();
	let nextColumnId = 1;
	let nextRowId = 1;
	const firstInPrimaryWrapper = new WeakSet<Element>();
	const items: HTMLElement[] = [];
	const nodes: NavNode[] = [];
	const active = document.activeElement;
	let activeIndex = -1;

	for (const element of ordered) {
		if (!isAvailable(element)) continue;
		if (element.closest("[data-captures-keys]") !== null) continue;
		const frame = element.closest("[data-focus-frame]");
		if (frame !== null && frame !== element) continue;
		if (
			scrollEl?.contains(element) &&
			element.matches("a[href]") &&
			element.closest(".yaa-prose") !== null
		) {
			continue;
		}
		const rect = effectiveRect(element);
		if (rect === undefined) continue;

		const colEl = element.closest("[data-nav-column]");
		let columnGroup: number | undefined;
		if (colEl !== null) {
			columnGroup = columnIds.get(colEl);
			if (columnGroup === undefined) {
				columnGroup = nextColumnId++;
				columnIds.set(colEl, columnGroup);
			}
		}

		const rowEl = element.closest("[data-nav-row]");
		let rowGroup: number | undefined;
		if (rowEl !== null) {
			rowGroup = rowIds.get(rowEl);
			if (rowGroup === undefined) {
				rowGroup = nextRowId++;
				rowIds.set(rowEl, rowGroup);
			}
		}

		let primary =
			element.hasAttribute("data-nav-primary") ||
			element.hasAttribute("data-row");
		if (element.hasAttribute("data-toggle-group-item")) {
			primary = element.getAttribute("data-state") === "on";
		} else if (!primary) {
			const marked = element.closest("[data-nav-primary]");
			if (marked !== null && !firstInPrimaryWrapper.has(marked)) {
				firstInPrimaryWrapper.add(marked);
				primary = true;
			}
		}

		const index = items.length;
		if (element === active) activeIndex = index;
		items.push(element);
		nodes.push({ index, rect, rowGroup, columnGroup, primary });
	}
	return { items, nodes, activeIndex };
};

const activeNavScroll = (
	container: HTMLElement,
	active: Element | null,
): HTMLElement | undefined => {
	const candidates = [
		...container.querySelectorAll<HTMLElement>("[data-nav-scroll]"),
	].filter(
		(element) =>
			element.checkVisibility({ visibilityProperty: true }) &&
			element.closest("[data-captures-keys]") === null,
	);
	if (candidates.length === 0) return undefined;
	if (active !== null) {
		const holding = candidates.find((candidate) => candidate.contains(active));
		if (holding !== undefined) return holding;
	}
	return candidates[0];
};

const findScrollable = (
	container: HTMLElement,
	active: Element | null,
	preferred: HTMLElement | undefined,
): HTMLElement | undefined => {
	if (
		preferred !== undefined &&
		preferred.scrollHeight > preferred.clientHeight + EDGE_SLACK
	) {
		return preferred;
	}
	if (active instanceof HTMLElement) {
		let node: HTMLElement | null = active;
		while (node !== null) {
			if (
				node.closest("[data-captures-keys]") === null &&
				(node === container
					? node.scrollHeight > node.clientHeight + EDGE_SLACK
					: isScrollableY(node))
			) {
				return node;
			}
			if (node === container) break;
			node = node.parentElement;
		}
	}
	let best: { element: HTMLElement; area: number } | undefined;
	for (const element of container.querySelectorAll<HTMLElement>("*")) {
		if (
			element.closest("[data-captures-keys]") !== null ||
			!element.checkVisibility({ visibilityProperty: true }) ||
			!isScrollableY(element)
		) {
			continue;
		}
		const area = element.clientWidth * element.clientHeight;
		if (best === undefined || area > best.area) best = { element, area };
	}
	if (best !== undefined) return best.element;
	if (container.scrollHeight > container.clientHeight + EDGE_SLACK) {
		return container;
	}
	return undefined;
};

const applyScroll = (
	element: HTMLElement,
	action:
		| "next"
		| "previous"
		| "first"
		| "last"
		| "halfPageDown"
		| "halfPageUp",
): boolean => {
	const half = Math.max(LINE_STEP, Math.floor(element.clientHeight / 2));
	switch (action) {
		case "next":
			if (!canScrollDown(element)) return false;
			element.scrollTop += LINE_STEP;
			return true;
		case "previous":
			if (!canScrollUp(element)) return false;
			element.scrollTop -= LINE_STEP;
			return true;
		case "halfPageDown":
			if (!canScrollDown(element)) return false;
			element.scrollTop += half;
			return true;
		case "halfPageUp":
			if (!canScrollUp(element)) return false;
			element.scrollTop -= half;
			return true;
		case "first":
			if (!canScrollUp(element)) return false;
			element.scrollTop = 0;
			return true;
		case "last":
			if (!canScrollDown(element)) return false;
			element.scrollTop = element.scrollHeight;
			return true;
	}
};

const focusTarget = (target: HTMLElement) => {
	arrive(target, { focusVisible: true });
	(target.closest(".yaa-row") ?? target).scrollIntoView({
		block: "nearest",
		inline: "nearest",
	});
};

const isReadingPosition = (
	scrollEl: HTMLElement,
	active: Element | null,
	container: HTMLElement,
	items: readonly HTMLElement[],
) => {
	if (active === scrollEl) return true;
	if (
		active !== null &&
		scrollEl.contains(active) &&
		active.closest(".yaa-prose") !== null
	) {
		return true;
	}
	if (
		active === container ||
		active === null ||
		!container.contains(active) ||
		active.contains(scrollEl)
	) {
		if (scrollEl.hasAttribute("data-focus-entry")) return true;
		const scrollRect = scrollEl.getBoundingClientRect();
		return !items.some(
			(item) =>
				item.getBoundingClientRect().bottom <= scrollRect.top + EDGE_SLACK,
		);
	}
	return false;
};

const handleNavScroll = (
	container: HTMLElement,
	scrollEl: HTMLElement,
	action: NavAction,
	items: readonly HTMLElement[],
	nodes: readonly NavNode[],
	rows: readonly NavRow[],
	activeIndex: number,
): boolean | undefined => {
	const active = document.activeElement;
	const scrollRect = scrollEl.getBoundingClientRect();
	const scrollable = scrollEl.scrollHeight > scrollEl.clientHeight + EDGE_SLACK;

	if (isReadingPosition(scrollEl, active, container, items)) {
		if (
			action === "halfPageDown" ||
			action === "halfPageUp" ||
			action === "first" ||
			action === "last"
		) {
			if (!scrollable) return false;
			applyScroll(scrollEl, action);
			return true;
		}
		if (action === "next") {
			if (scrollable && applyScroll(scrollEl, "next")) return true;
			// Leave the bottom of the reading box for items inside/below it.
			const after = nodes.find(({ index, rect }) => {
				const item = items[index];
				if (item === undefined) return false;
				return (
					scrollEl.contains(item) || rect.top >= scrollRect.bottom - EDGE_SLACK
				);
			});
			const target = after === undefined ? undefined : items[after.index];
			if (target !== undefined) {
				focusTarget(target);
				return true;
			}
			return false;
		}
		if (action === "previous") {
			if (scrollable && applyScroll(scrollEl, "previous")) return true;
			// Leave the top of the reading box for items above it.
			const before = [...nodes]
				.reverse()
				.find(
					({ index, rect }) =>
						!scrollEl.contains(items[index] ?? null) &&
						rect.bottom <= scrollRect.top + EDGE_SLACK,
				);
			const target = before === undefined ? undefined : items[before.index];
			if (target !== undefined) {
				focusTarget(target);
				return true;
			}
			return false;
		}
		// Horizontal move from the reading box reaches sidebars (such as TOC).
		const side = nodes
			.filter(({ rect }) =>
				action === "right"
					? rect.left >= scrollRect.right - EDGE_SLACK
					: rect.right <= scrollRect.left + EDGE_SLACK,
			)
			.sort((a, b) => a.rect.top - b.rect.top)[0];
		const target = side === undefined ? undefined : items[side.index];
		if (target !== undefined) {
			focusTarget(target);
			return true;
		}
		return false;
	}

	// Returning from a sidebar (such as TOC) back into the reading box.
	if (
		(action === "left" || action === "right") &&
		active instanceof HTMLElement &&
		!scrollEl.contains(active)
	) {
		const activeRect = active.getBoundingClientRect();
		const beside =
			action === "left"
				? activeRect.left >= scrollRect.right - EDGE_SLACK
				: activeRect.right <= scrollRect.left + EDGE_SLACK;
		if (beside) {
			const sameRowHasItem = nodes.some(
				({ index, rect }) =>
					items[index] !== active &&
					Math.min(rect.bottom, activeRect.bottom) -
						Math.max(rect.top, activeRect.top) >
						EDGE_SLACK &&
					(action === "left"
						? rect.left < activeRect.left &&
							rect.left >= scrollRect.right - EDGE_SLACK
						: rect.left > activeRect.left &&
							rect.right <= scrollRect.left + EDGE_SLACK),
			);
			if (!sameRowHasItem) {
				arrive(scrollEl, { focusVisible: true });
				return true;
			}
		}
	}

	if (!scrollable) return undefined;

	// Entering the reading box from controls above or below it.
	if (
		active instanceof HTMLElement &&
		container.contains(active) &&
		activeIndex >= 0
	) {
		const activeRect = active.getBoundingClientRect();
		if (
			action === "next" &&
			!scrollEl.contains(active) &&
			activeRect.bottom <= scrollRect.top + EDGE_SLACK
		) {
			const nextIndex = stepVertical(rows, activeIndex, 1, false);
			const nextItem = nextIndex === undefined ? undefined : items[nextIndex];
			if (
				nextItem === undefined ||
				scrollEl.contains(nextItem) ||
				nextItem.getBoundingClientRect().top >= scrollRect.bottom - EDGE_SLACK
			) {
				arrive(scrollEl, { focusVisible: true });
				applyScroll(scrollEl, "next");
				return true;
			}
		}
		if (action === "previous") {
			const prevIndex = stepVertical(rows, activeIndex, -1, false);
			const prevItem = prevIndex === undefined ? undefined : items[prevIndex];
			if (scrollEl.contains(active)) {
				if (
					(prevItem === undefined || !scrollEl.contains(prevItem)) &&
					canScrollUp(scrollEl)
				) {
					arrive(scrollEl, { focusVisible: true });
					applyScroll(scrollEl, "previous");
					return true;
				}
			} else if (activeRect.top >= scrollRect.bottom - EDGE_SLACK) {
				if (
					prevItem === undefined ||
					(!scrollEl.contains(prevItem) &&
						prevItem.getBoundingClientRect().bottom <=
							scrollRect.top + EDGE_SLACK)
				) {
					arrive(scrollEl, { focusVisible: true });
					applyScroll(scrollEl, "previous");
					return true;
				}
			}
		}
	}
	return undefined;
};

// Navigates inside `container` using visual 2D rows and scroll-first reading
// boxes, falling back to scrolling when no focusable item exists in that
// direction. Returns true if focus moved or content scrolled.
export const navigateContainer = (
	container: HTMLElement,
	action: NavAction,
	options?: {
		wrap?: boolean | undefined;
		orientation?: "vertical" | "horizontal" | undefined;
	},
): boolean => {
	const wrap = options?.wrap ?? false;
	const orientation = options?.orientation ?? "vertical";
	const active = document.activeElement;
	const scrollEl = activeNavScroll(container, active);
	const { items, nodes, activeIndex } = collectItems(container, scrollEl);
	const rows = groupRows(nodes);

	if (scrollEl !== undefined && orientation === "vertical") {
		const handled = handleNavScroll(
			container,
			scrollEl,
			action,
			items,
			nodes,
			rows,
			activeIndex,
		);
		if (handled !== undefined) return handled;
	}

	const scroller = findScrollable(container, active, scrollEl);
	const halfViewport = scroller?.clientHeight
		? Math.floor(scroller.clientHeight / 2)
		: FALLBACK_VIEWPORT;

	let targetIndex: number | undefined;
	switch (action) {
		case "next":
			if (orientation === "horizontal") return false;
			targetIndex = stepVertical(rows, activeIndex, 1, wrap);
			break;
		case "previous":
			if (orientation === "horizontal") return false;
			targetIndex = stepVertical(rows, activeIndex, -1, wrap);
			break;
		case "left":
			targetIndex = stepHorizontal(
				rows,
				activeIndex,
				-1,
				wrap && orientation === "horizontal",
			);
			break;
		case "right":
			targetIndex = stepHorizontal(
				rows,
				activeIndex,
				1,
				wrap && orientation === "horizontal",
			);
			break;
		case "first":
			if (orientation === "horizontal") {
				targetIndex = rows[0]?.items[0]?.index;
			} else {
				targetIndex = jumpEdge(rows, activeIndex, "first");
			}
			break;
		case "last":
			if (orientation === "horizontal") {
				const lastRow = rows[rows.length - 1];
				targetIndex = lastRow?.items[lastRow.items.length - 1]?.index;
			} else {
				targetIndex = jumpEdge(rows, activeIndex, "last");
			}
			break;
		case "halfPageDown":
			if (orientation === "horizontal") return false;
			targetIndex = stepHalfPage(rows, activeIndex, 1, halfViewport);
			break;
		case "halfPageUp":
			if (orientation === "horizontal") return false;
			targetIndex = stepHalfPage(rows, activeIndex, -1, halfViewport);
			break;
	}

	const target = targetIndex === undefined ? undefined : items[targetIndex];
	if (target !== undefined) {
		focusTarget(target);
		return true;
	}

	if (
		scroller !== undefined &&
		(action === "next" ||
			action === "previous" ||
			action === "first" ||
			action === "last" ||
			action === "halfPageDown" ||
			action === "halfPageUp")
	) {
		return applyScroll(scroller, action);
	}
	return false;
};
