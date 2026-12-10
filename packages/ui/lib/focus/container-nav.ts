import type { Attachment } from "svelte/attachments";
import { focusableItems, NAV_PRIMARY } from "./focus-memory.ts";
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

const hasScrollOverflowY = (element: HTMLElement) => {
	const { overflowY } = getComputedStyle(element);
	return (
		overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay"
	);
};

const isScrollableY = (element: HTMLElement) =>
	element.scrollHeight > element.clientHeight + EDGE_SLACK &&
	hasScrollOverflowY(element);

const findScrollAncestor = (
	element: HTMLElement,
	container: HTMLElement,
): HTMLElement | undefined => {
	let node = element.parentElement;
	while (node !== null && node !== container) {
		if (hasScrollOverflowY(node)) return node;
		node = node.parentElement;
	}
	return undefined;
};

const findStickyAncestor = (
	element: HTMLElement,
	scrollParent: HTMLElement,
): HTMLElement | undefined => {
	let node: HTMLElement | null = element;
	while (node !== null && node !== scrollParent) {
		if (getComputedStyle(node).position === "sticky") return node;
		node = node.parentElement;
	}
	return undefined;
};

const flattenFlowChildren = (parent: HTMLElement): HTMLElement[] => {
	const result: HTMLElement[] = [];
	for (const child of parent.children) {
		if (!(child instanceof HTMLElement)) continue;
		const style = getComputedStyle(child);
		if (
			style.display === "none" ||
			style.position === "absolute" ||
			style.position === "fixed"
		) {
			continue;
		}
		if (style.display === "contents") {
			result.push(...flattenFlowChildren(child));
		} else {
			result.push(child);
		}
	}
	return result;
};

const unstuckLocalTop = (
	sticky: HTMLElement,
	scrollParent: HTMLElement,
	zone: { top: number; scrollTop: number },
	cache: WeakMap<HTMLElement, number>,
): number => {
	const cached = cache.get(sticky);
	if (cached !== undefined) return cached;

	let layoutParent = sticky.parentElement;
	while (
		layoutParent !== null &&
		layoutParent !== scrollParent &&
		getComputedStyle(layoutParent).display === "contents"
	) {
		layoutParent = layoutParent.parentElement;
	}
	const parent = layoutParent ?? scrollParent;
	const siblings = flattenFlowChildren(parent);
	const pos = siblings.indexOf(sticky);
	const isSticky = (node: HTMLElement) =>
		getComputedStyle(node).position === "sticky";

	let resolved: number | undefined;
	if (pos >= 0) {
		let prevIdx = -1;
		for (let i = pos - 1; i >= 0; i -= 1) {
			const sibling = siblings[i];
			if (sibling !== undefined && !isSticky(sibling)) {
				prevIdx = i;
				break;
			}
		}
		if (prevIdx >= 0) {
			const prev = siblings[prevIdx];
			if (prev !== undefined) {
				let top =
					prev.getBoundingClientRect().bottom - zone.top + zone.scrollTop;
				for (let i = prevIdx + 1; i < pos; i += 1) {
					const between = siblings[i];
					if (between !== undefined)
						top += between.getBoundingClientRect().height;
				}
				resolved = top;
			}
		} else {
			let nextIdx = -1;
			for (let i = pos + 1; i < siblings.length; i += 1) {
				const sibling = siblings[i];
				if (sibling !== undefined && !isSticky(sibling)) {
					nextIdx = i;
					break;
				}
			}
			if (nextIdx >= 0) {
				const next = siblings[nextIdx];
				if (next !== undefined) {
					let top =
						next.getBoundingClientRect().top - zone.top + zone.scrollTop;
					for (let i = pos; i < nextIdx; i += 1) {
						const between = siblings[i];
						if (between !== undefined) {
							top -= between.getBoundingClientRect().height;
						}
					}
					resolved = top;
				}
			} else {
				const paddingTop =
					Number.parseFloat(getComputedStyle(parent).paddingTop) || 0;
				let top =
					(parent === scrollParent
						? 0
						: parent.getBoundingClientRect().top - zone.top + zone.scrollTop) +
					paddingTop;
				for (let i = 0; i < pos; i += 1) {
					const before = siblings[i];
					if (before !== undefined)
						top += before.getBoundingClientRect().height;
				}
				resolved = top;
			}
		}
	}
	const finalTop =
		resolved ?? sticky.getBoundingClientRect().top - zone.top + zone.scrollTop;
	cache.set(sticky, finalTop);
	return finalTop;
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
	const scrollZones = new WeakMap<
		HTMLElement,
		{ id: number; top: number; scrollTop: number }
	>();
	const stickyTopCache = new WeakMap<HTMLElement, number>();
	let nextColumnId = 1;
	let nextRowId = 1;
	let nextScrollId = 1;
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

		let primary = element.matches(NAV_PRIMARY);
		if (element.hasAttribute("data-toggle-group-item")) {
			primary = element.getAttribute("data-state") === "on";
		} else if (!primary) {
			const marked = element.closest("[data-nav-primary]");
			if (marked !== null && !firstInPrimaryWrapper.has(marked)) {
				firstInPrimaryWrapper.add(marked);
				primary = true;
			}
		}

		const scrollParent = findScrollAncestor(element, container);
		let scrollGroup: number | undefined;
		let zoneTop: number | undefined;
		let localTop: number | undefined;
		let localBottom: number | undefined;
		if (scrollParent !== undefined) {
			let zone = scrollZones.get(scrollParent);
			if (zone === undefined) {
				zone = {
					id: nextScrollId++,
					top: scrollParent.getBoundingClientRect().top,
					scrollTop: scrollParent.scrollTop,
				};
				scrollZones.set(scrollParent, zone);
			}
			scrollGroup = zone.id;
			zoneTop = zone.top;
			const sticky = findStickyAncestor(element, scrollParent);
			if (sticky !== undefined) {
				const stickyRect = sticky.getBoundingClientRect();
				const baseTop = unstuckLocalTop(
					sticky,
					scrollParent,
					zone,
					stickyTopCache,
				);
				localTop = baseTop + (rect.top - stickyRect.top);
				localBottom = baseTop + (rect.bottom - stickyRect.top);
			} else {
				localTop = rect.top - zone.top + zone.scrollTop;
				localBottom = rect.bottom - zone.top + zone.scrollTop;
			}
		}

		const index = items.length;
		if (element === active) activeIndex = index;
		items.push(element);
		nodes.push({
			index,
			rect,
			scrollGroup,
			zoneTop,
			localTop,
			localBottom,
			rowGroup,
			columnGroup,
			primary,
		});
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
		const aboveScroll =
			!scrollEl.contains(active) &&
			activeRect.bottom <= scrollRect.top + EDGE_SLACK;
		const belowScroll =
			!scrollEl.contains(active) &&
			activeRect.top >= scrollRect.bottom - EDGE_SLACK;

		if (aboveScroll) {
			if (action === "next" || action === "halfPageDown") {
				const nextIndex = stepVertical(rows, activeIndex, 1, false);
				const nextItem = nextIndex === undefined ? undefined : items[nextIndex];
				if (
					nextItem === undefined ||
					scrollEl.contains(nextItem) ||
					nextItem.getBoundingClientRect().top >= scrollRect.bottom - EDGE_SLACK
				) {
					arrive(scrollEl, { focusVisible: true });
					applyScroll(scrollEl, action);
					return true;
				}
			}
			if (action === "last") {
				const hasBelow = nodes.some(({ index, rect }) => {
					const item = items[index];
					return (
						item !== undefined &&
						(scrollEl.contains(item) ||
							rect.top >= scrollRect.bottom - EDGE_SLACK)
					);
				});
				if (!hasBelow) {
					arrive(scrollEl, { focusVisible: true });
					applyScroll(scrollEl, "last");
					return true;
				}
			}
			if (
				(action === "first" || action === "halfPageUp") &&
				canScrollUp(scrollEl) &&
				stepVertical(rows, activeIndex, -1, false) === undefined
			) {
				arrive(scrollEl, { focusVisible: true });
				applyScroll(scrollEl, action);
				return true;
			}
		}

		if (action === "previous" || action === "halfPageUp") {
			const prevIndex = stepVertical(rows, activeIndex, -1, false);
			const prevItem = prevIndex === undefined ? undefined : items[prevIndex];
			if (scrollEl.contains(active)) {
				if (
					(prevItem === undefined || !scrollEl.contains(prevItem)) &&
					canScrollUp(scrollEl)
				) {
					arrive(scrollEl, { focusVisible: true });
					applyScroll(scrollEl, action);
					return true;
				}
			} else if (belowScroll) {
				if (
					prevItem === undefined ||
					(!scrollEl.contains(prevItem) &&
						prevItem.getBoundingClientRect().bottom <=
							scrollRect.top + EDGE_SLACK)
				) {
					arrive(scrollEl, { focusVisible: true });
					applyScroll(scrollEl, action);
					return true;
				}
			}
		}

		if (
			action === "first" &&
			(scrollEl.contains(active) || belowScroll) &&
			canScrollUp(scrollEl)
		) {
			const hasAbove = nodes.some(
				({ index, rect }) =>
					!scrollEl.contains(items[index] ?? null) &&
					rect.bottom <= scrollRect.top + EDGE_SLACK,
			);
			if (!hasAbove) {
				arrive(scrollEl, { focusVisible: true });
				applyScroll(scrollEl, "first");
				return true;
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

	// Found only when needed: looking for it may walk the whole container.
	let found: { scroller: HTMLElement | undefined } | undefined;
	const scrollerOf = () => {
		found ??= { scroller: findScrollable(container, active, scrollEl) };
		return found.scroller;
	};
	const halfViewport = () => {
		const height = scrollerOf()?.clientHeight;
		return height ? Math.floor(height / 2) : FALLBACK_VIEWPORT;
	};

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
			targetIndex = stepHalfPage(rows, activeIndex, 1, halfViewport());
			break;
		case "halfPageUp":
			if (orientation === "horizontal") return false;
			targetIndex = stepHalfPage(rows, activeIndex, -1, halfViewport());
			break;
	}

	const target = targetIndex === undefined ? undefined : items[targetIndex];
	if (target !== undefined && target !== active) {
		focusTarget(target);
		return true;
	}

	if (
		action === "next" ||
		action === "previous" ||
		action === "first" ||
		action === "last" ||
		action === "halfPageDown" ||
		action === "halfPageUp"
	) {
		const scroller = scrollerOf();
		return scroller !== undefined && applyScroll(scroller, action);
	}
	return false;
};
