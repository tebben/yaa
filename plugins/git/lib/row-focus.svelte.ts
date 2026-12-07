import { focusShown } from "@yaa/ui/scroll";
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
	// The index of the row focus is on; -1 when it is on none.
	const focused = () => {
		const { section, path } = active();
		return order().findIndex(
			(row) => row.section === section && row.path === path,
		);
	};
	const focusRow = async (index: number) => {
		const rows = order();
		const row = rows[Math.min(Math.max(index, 0), rows.length - 1)];
		if (row === undefined) return;
		kept = row;
		await tick();
		if (list === undefined) return;
		await focusShown(
			list,
			`[data-section="${CSS.escape(row.section)}"][data-path="${CSS.escape(row.path)}"]`,
		);
	};
	const keep = () => {
		const { section, path } = active();
		if (section !== undefined && path !== undefined) kept = { section, path };
	};

	return {
		active,
		focused,
		focusRow,
		count: () => order().length,
		get scroller() {
			return list;
		},
		// Where in its section's rows the kept row is; -1 when not in it.
		keptIn: (section: string, paths: readonly { path: string }[]) =>
			kept?.section === section
				? paths.findIndex((row) => row.path === kept?.path)
				: -1,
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
