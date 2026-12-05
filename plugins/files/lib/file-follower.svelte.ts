import type { PanelContext } from "@yaa/plugin-api/ui";
import { tick } from "svelte";
import type { FileListing } from "./file-listing.svelte.ts";
import { ancestors, type Row } from "./file-tree.ts";

// Scrolls the list so the row is in its middle, or as near as the list's ends
// let it. Only the list scrolls, not what holds it.
const centre = (list: HTMLElement, row: HTMLElement) => {
	const offset =
		row.getBoundingClientRect().top - list.getBoundingClientRect().top;
	list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
};

// Follows the editor: each time it says which file it shows, has the tree open
// to it and centres its row, without taking focus. A row that is not there
// yet, or a list that is not on screen, is scrolled to once it is.
export const createFileFollower = ({
	panel,
	files,
	rows,
	list,
	follow,
}: {
	panel: PanelContext;
	files: FileListing;
	// The tree's rows; none while it shows something else.
	rows: () => readonly Row[];
	// The element the rows scroll in.
	list: () => HTMLElement | undefined;
	// Selects the path and expands the folders it is in.
	follow: (path: string) => void;
}) => {
	// The file still to be scrolled to.
	let wanted = $state<string>();
	// Whether the list takes up room, which it does not in a hidden tab.
	let visible = $state(false);
	// The folders asked to be read for the wanted file.
	const read = new Set<string>();
	// The file last opened from the tree, and where the list was scrolled then.
	let opened: { path: string; top: number | undefined } | undefined;

	panel.watchShownFile((path) => {
		if (path === undefined) return;
		read.clear();
		wanted = path;
		follow(path);
	});

	$effect(() => {
		const element = list();
		if (element === undefined) return;
		const observer = new ResizeObserver(() => {
			visible = element.clientHeight > 0;
		});
		observer.observe(element);
		return () => observer.disconnect();
	});

	$effect(() => {
		const path = wanted;
		if (path === undefined) return;
		const shown = rows();
		// An ignored folder or a submodule on the way is read as it opens.
		const folders = new Set(ancestors(path));
		for (const row of shown) {
			if (row.lazy && folders.has(row.path) && !read.has(row.path)) {
				read.add(row.path);
				void files.load(row.path);
			}
		}
		const index = shown.findIndex((row) => row.path === path);
		if (index < 0 || !visible) return;
		void tick().then(() => {
			const element = list();
			// The followed row is current, so it is rendered.
			const row = element?.querySelector<HTMLElement>(
				`[data-path="${CSS.escape(path)}"]`,
			);
			// A row just clicked stays under the pointer.
			const stays = opened?.path === path && opened.top === element?.scrollTop;
			if (element && row && !stays) centre(element, row);
			if (wanted === path) wanted = undefined;
		});
	});

	return {
		// The tree itself opens the file: its row stays where it is until the
		// list is scrolled.
		openedHere(path: string) {
			opened = { path, top: list()?.scrollTop };
		},
	};
};
