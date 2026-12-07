import {
	focusShown,
	type VirtualRowsAlign,
	type VirtualRowsHandle,
} from "@yaa/ui/scroll";
import { tick } from "svelte";

// A row the list keys move to, by its button's `data-section` and
// `data-path`.
export type RowId = { section: string; path: string };

// Focus in the panel's list, whose long sections render only the rows near
// the view. Keys move by the rows' order, not by the buttons on screen, and
// the row last focused stays rendered while scrolled away.
export const createRowFocus = (order: () => readonly RowId[]) => {
	let list = $state.raw<HTMLElement>();
	let kept = $state.raw<RowId>();
	const virtuals = new Map<string, VirtualRowsHandle>();
	let focusRequest = 0;

	// The row with focus, as far as its button says.
	const active = (): {
		section?: string | undefined;
		path?: string | undefined;
	} => {
		const element = document.activeElement;
		if (!(element instanceof HTMLElement) || !list?.contains(element)) {
			return {};
		}
		const row =
			element.closest<HTMLElement>("[data-section][data-path]") ??
			element
				.closest("li")
				?.querySelector<HTMLElement>("[data-section][data-path]");
		return row?.dataset ?? {};
	};
	// The section heading with focus, if focus is on a section header or its actions.
	const sectionHeader = (): string | undefined => {
		const element = document.activeElement;
		if (!(element instanceof HTMLElement) || !list?.contains(element)) {
			return undefined;
		}
		return element.closest<HTMLElement>("[data-section-header]")?.dataset[
			"sectionHeader"
		];
	};
	// The index of the row focus is on; -1 when it is on none.
	const focused = () => {
		const { section, path } = active();
		return order().findIndex(
			(row) => row.section === section && row.path === path,
		);
	};
	const focusRow = async (
		index: number,
		align: VirtualRowsAlign = "nearest",
	) => {
		const rows = order();
		if (rows.length === 0) return;
		const clamped = Math.min(Math.max(index, 0), rows.length - 1);
		const row = rows[clamped];
		if (row === undefined) return;
		const request = ++focusRequest;
		const sectionStart = rows.findIndex(
			(candidate) => candidate.section === row.section,
		);
		const sectionIndex = sectionStart < 0 ? 0 : clamped - sectionStart;
		kept = row;
		await tick();
		if (request !== focusRequest || list === undefined) return;
		const selector = `[data-section="${CSS.escape(row.section)}"][data-path="${CSS.escape(row.path)}"]`;
		const existing = list.querySelector<HTMLElement>(selector);
		const listRect = list.getBoundingClientRect();
		const inView =
			existing?.checkVisibility({ visibilityProperty: true }) === true &&
			existing.getBoundingClientRect().bottom > listRect.top &&
			existing.getBoundingClientRect().top < listRect.bottom;
		if (!inView) {
			virtuals.get(row.section)?.scrollToIndex(sectionIndex, align);
		}
		await focusShown(list, selector, {
			align,
			isCurrent: () => request === focusRequest,
		});
	};
	const keep = () => {
		const { section, path } = active();
		if (section !== undefined && path !== undefined) kept = { section, path };
	};

	return {
		active,
		sectionHeader,
		focused,
		focusRow,
		rows: order,
		count: () => order().length,
		get scroller() {
			return list;
		},
		// Where in its section's rows the kept row is; -1 when not in it.
		keptIn: (section: string, paths: readonly { path: string }[]) =>
			kept?.section === section
				? paths.findIndex((row) => row.path === kept?.path)
				: -1,
		attachVirtual: (section: string) => (handle: VirtualRowsHandle) => {
			virtuals.set(section, handle);
			return () => {
				if (virtuals.get(section) === handle) virtuals.delete(section);
			};
		},
		attach: (element: HTMLElement) => {
			list = element;
			element.addEventListener("focusin", keep);
			return () => {
				element.removeEventListener("focusin", keep);
				list = undefined;
			};
		},
	};
};
