import type { PanelContext } from "@yaa/plugin-api/ui";
import { arrive, editField } from "@yaa/ui/focus";
import {
	focusShown,
	type VirtualRowsAlign,
	type VirtualRowsHandle,
} from "@yaa/ui/scroll";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import * as z from "zod";
import { createFileEdits } from "./file-edits.svelte.ts";
import { createFileFollower } from "./file-follower.svelte.ts";
import { createFileListing } from "./file-listing.svelte.ts";
import {
	ancestors,
	filterFiles,
	parentOf,
	type Row,
	stickyRows,
	visibleRows,
} from "./file-tree.ts";

const settings = z.object({
	"files.showFolderIcons": z.boolean(),
	"files.alwaysShowFilter": z.boolean(),
});

// How many matches the filter shows.
const FILTER_LIMIT = 100;
// How many folders the list holds at its top, as VS Code's tree does.
const STICKY_LIMIT = 7;

// The files panel: the rows on screen, which of them keys act on, and the
// panel's commands.
export const createFilesPanel = (panel: PanelContext) => {
	const files = createFileListing(panel);
	let showFolderIcons = $state(false);
	let alwaysShowFilter = $state(false);
	panel.settings.watch((values) => {
		const parsed = settings.parse(values);
		showFolderIcons = parsed["files.showFolderIcons"];
		alwaysShowFilter = parsed["files.alwaysShowFilter"];
	});
	let expanded = $state.raw<ReadonlySet<string>>(new Set());
	let expandedDirty = false;
	const saveExpanded = (next: ReadonlySet<string>) => {
		expanded = next;
		expandedDirty = true;
		void panel.storage
			.set("expanded", next.size === 0 ? undefined : [...next])
			.catch(() => undefined);
	};
	void panel.storage.get("expanded").then(
		(stored) => {
			if (
				!expandedDirty &&
				Array.isArray(stored) &&
				stored.every((entry): entry is string => typeof entry === "string")
			) {
				expanded = new Set(stored);
			}
		},
		() => undefined,
	);
	let query = $state("");
	// The filter field shows from its command until it is cleared, or left
	// empty; or always, when the setting says so.
	let filterOpened = $state(false);
	const filterShown = $derived(filterOpened || alwaysShowFilter);
	// The row that had focus last.
	let current = $state<string>();

	const filtering = $derived(query.trim() !== "");
	const rows = $derived.by(() => {
		const { tree } = files;
		if (tree === undefined) return [];
		return filtering
			? filterFiles(tree, query, FILTER_LIMIT)
			: visibleRows(tree, expanded);
	});
	const kept = $derived(rows.findIndex((row) => row.path === current));
	const selected = $derived(rows[kept]);

	// The element the rows scroll in, the virtualizer handle, and the filter
	// field, to move focus between them.
	let list = $state.raw<HTMLElement>();
	let virtual: VirtualRowsHandle | undefined;
	let field: HTMLInputElement | undefined;
	let focusRequest = 0;

	// How far the list is scrolled and how many rows it shows, in rows, for
	// the folders held at its top.
	let at = $state(0);
	let shownRows = $state(0);
	// The width of the list's scrollbar, which the held rows leave free.
	let gutter = $state(0);
	let rowHeight = 1;
	const measure = () => {
		if (list === undefined) return;
		rowHeight = Number.parseFloat(
			getComputedStyle(list).getPropertyValue("--spacing-row"),
		);
		at = list.scrollTop / rowHeight;
		shownRows = list.clientHeight / rowHeight;
		gutter = list.offsetWidth - list.clientWidth;
	};
	$effect(() => {
		const element = list;
		if (element === undefined) return;
		measure();
		const resized = new ResizeObserver(measure);
		resized.observe(element);
		element.addEventListener("scroll", measure, { passive: true });
		return () => {
			resized.disconnect();
			element.removeEventListener("scroll", measure);
		};
	});
	// Never more than half the view.
	const held = $derived(
		stickyRows(
			rows,
			at,
			Math.min(STICKY_LIMIT, Math.floor(shownRows / 2)),
		).flatMap(({ index, top }) => {
			const row = rows[index];
			return row === undefined ? [] : [{ row, top }];
		}),
	);

	// Only rows near the view are rendered, and the current one: a row
	// becomes current before it takes focus.
	const focusRow = async (
		index: number,
		align: VirtualRowsAlign = "nearest",
	) => {
		const row = rows[index];
		if (row === undefined) return;
		const request = ++focusRequest;
		current = row.path;
		await tick();
		if (request !== focusRequest || list === undefined) return;
		const selector = `[data-path="${CSS.escape(row.path)}"]`;
		const existing = list.querySelector<HTMLElement>(selector);
		const listRect = list.getBoundingClientRect();
		const inView =
			existing?.checkVisibility({ visibilityProperty: true }) === true &&
			existing.getBoundingClientRect().bottom > listRect.top &&
			existing.getBoundingClientRect().top < listRect.bottom;
		if (!inView) {
			virtual?.scrollToIndex(index, align);
		}
		const settled = await focusShown(list, selector, {
			align,
			isCurrent: () => request === focusRequest,
		});
		if (settled && request === focusRequest) {
			if (align === "end" && index === rows.length - 1) {
				list.scrollTop = list.scrollHeight;
			} else if (align === "start" && index === 0) {
				list.scrollTop = 0;
			}
		}
	};
	// The row of `path`, or else the first one, or the filter field.
	const focusPath = async (path: string | undefined) => {
		await tick();
		const index = rows.findIndex((row) => row.path === path);
		if (rows.length > 0) await focusRow(Math.max(index, 0));
		else if (field !== undefined) arrive(field, { focusVisible: true });
	};
	// The index of the row focus is on; -1 when it is on none.
	const focused = () => {
		const active = document.activeElement;
		if (!(active instanceof HTMLElement) || !list?.contains(active)) return -1;
		return rows.findIndex((row) => row.path === active.dataset["path"]);
	};

	const setExpanded = (path: string, open: boolean) => {
		const lazy = rows.some((row) => row.path === path && row.lazy);
		const next = new Set(expanded);
		if (open) next.add(path);
		else next.delete(path);
		saveExpanded(next);
		if (open && lazy) void files.load(path);
	};

	const closeFilter = () => {
		query = "";
		filterOpened = false;
	};

	// Shows the row of a path that was just made or moved.
	const reveal = async (path: string) => {
		closeFilter();
		saveExpanded(new Set([...expanded, ...ancestors(path)]));
		current = path;
		await focusPath(path);
	};

	// The tree opens down to the editor's file and selects it.
	const follower = createFileFollower({
		panel,
		files,
		rows: () => (filtering ? [] : rows),
		list: () => list,
		follow(path) {
			current = path;
			saveExpanded(new Set([...expanded, ...ancestors(path)]));
		},
	});

	const edits = createFileEdits({
		files,
		selected: () => selected,
		reveal,
		leave: (path) => void focusPath(path ?? current),
	});

	// A click, or Enter, on a row: a folder opens or closes, a file opens in
	// the editor. A click previews it and stays here; Enter and a double click
	// move to the editor, and a double click keeps its tab.
	const activate = (path: string, by: "mouse" | "keys" | "double") => {
		current = path;
		const row = rows.find((candidate) => candidate.path === path);
		if (row === undefined) return;
		if (!row.folder) {
			const keep = by === "double";
			follower.openedHere(path);
			panel.openDocument({
				target: { kind: "file", path },
				keep,
				focus: by !== "mouse",
			});
		} else if (by !== "double") setExpanded(path, !row.expanded);
	};

	// The row a context menu is opening on, until the menu asks for its items.
	let aimed: Row | undefined;
	// What the selected row's commands copy and show.
	const onSelected = (act: (row: Row) => void) => () => {
		if (selected !== undefined) act(selected);
	};
	const copy = (text: string) => {
		panel.copy(text).catch(files.report);
	};

	panel.list({
		enabled: () => edits.edit === undefined,
		next: () => {
			if (rows.length === 0) return false;
			const at = focused();
			if (at >= rows.length - 1) return false;
			void focusRow(at < 0 ? 0 : at + 1);
			return true;
		},
		// Above the first row is the filter field, while it shows.
		previous: () => {
			const index = focused();
			if (index > 0) {
				void focusRow(index - 1);
				return true;
			}
			if (field !== undefined && document.activeElement !== field) {
				arrive(field, { focusVisible: true });
				return true;
			}
			return false;
		},
		first: () => {
			if (rows.length === 0) return false;
			void focusRow(0, "start");
			return true;
		},
		last: () => {
			if (rows.length === 0) return false;
			void focusRow(rows.length - 1, "end");
			return true;
		},
		halfPage: (direction) => {
			if (rows.length === 0) return false;
			const step = Math.max(1, Math.floor((shownRows || 10) / 2));
			const at = focused();
			const base = at < 0 ? (direction > 0 ? 0 : rows.length - 1) : at;
			const target = Math.min(
				Math.max(base + direction * step, 0),
				rows.length - 1,
			);
			void focusRow(target);
			return true;
		},
	});

	const commands: Record<string, () => void> = {
		// Opens a folder, then steps into it.
		"files.expand": () => {
			const row = rows[focused()];
			if (row?.folder !== true || filtering) return;
			if (!row.expanded) setExpanded(row.path, true);
			else if ((rows[focused() + 1]?.depth ?? 0) > row.depth) {
				void focusRow(focused() + 1);
			}
		},
		// Closes a folder, or steps out to the one holding the row.
		"files.collapse": () => {
			const row = rows[focused()];
			if (row === undefined || filtering) return;
			if (row.expanded) setExpanded(row.path, false);
			else void focusPath(parentOf(row.path) || row.path);
		},
		"files.filter": async () => {
			filterOpened = true;
			await tick();
			if (field === undefined) return;
			editField(field, { focusVisible: true });
			field.select();
		},
		"files.open": onSelected((row) => activate(row.path, "keys")),
		"files.copyPath": onSelected((row) =>
			copy(`${panel.worktree.path}/${row.path}`),
		),
		"files.copyRelativePath": onSelected((row) => copy(row.path)),
		"files.reveal": onSelected((row) => {
			panel.files.reveal(row.path).catch(files.report);
		}),
		"files.new": () => edits.create(),
		"files.newFolder": () => edits.create(true),
		"files.rename": edits.rename,
		"files.delete": edits.remove,
		"files.toggleIgnored": files.toggleIgnored,
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}
	// Backs out of whatever is open: an edit, then the filter. Registered only
	// while one is, so Escape is free otherwise.
	const cancellable = $derived(
		edits.edit !== undefined || filterOpened || query !== "",
	);
	$effect(() => {
		if (!cancellable) return;
		const cancel = panel.commands.register("files.cancel", () => {
			if (edits.cancel()) return;
			closeFilter();
			void focusPath(current);
		});
		return () => cancel.dispose();
	});

	return {
		files,
		edits,
		get rows() {
			return rows;
		},
		// The index of the current row, which stays rendered.
		get kept() {
			return kept;
		},
		get scroller() {
			return list;
		},
		get filtering() {
			return filtering;
		},
		// More files match than are shown.
		get truncated() {
			return filtering && rows.length === FILTER_LIMIT;
		},
		get current() {
			return current;
		},
		get showFolderIcons() {
			return showFolderIcons;
		},
		get filterShown() {
			return filterShown;
		},
		get query() {
			return query;
		},
		set query(text: string) {
			query = text;
		},
		// Focus left the filter field: an empty one goes.
		filterLeft() {
			if (query.trim() === "") closeFilter();
		},
		// The folders held at the list's top, outermost first.
		get held() {
			return held;
		},
		get gutter() {
			return gutter;
		},
		// A click on a held folder closes it, and its row takes the place the
		// held one had.
		async fold(path: string) {
			const index = rows.findIndex((row) => row.path === path);
			const row = rows[index];
			if (row === undefined) return;
			setExpanded(path, false);
			current = path;
			await tick();
			if (list !== undefined) list.scrollTop = (index - row.depth) * rowHeight;
			await focusRow(index);
		},
		list: ((element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		attachVirtual(handle: VirtualRowsHandle) {
			virtual = handle;
			return () => {
				if (virtual === handle) virtual = undefined;
			};
		},
		field: ((element: HTMLInputElement) => {
			field = element;
			return () => {
				field = undefined;
			};
		}) satisfies Attachment<HTMLInputElement>,
		focused(path: string) {
			current = path;
		},
		activate,
		// A right click, or the menu key, on a row: it takes focus, and the
		// context menu opening next is the file's or the folder's.
		aim(path: string, element: HTMLElement) {
			current = path;
			aimed = rows.find((row) => row.path === path);
			element.focus();
		},
		menu() {
			const row = aimed;
			aimed = undefined;
			if (row === undefined || edits.edit !== undefined) return [];
			return panel.commands.menu(row.folder ? "files.folder" : "files.file");
		},
		// Enter in the filter field moves to the first match.
		focusFirst() {
			void focusRow(0);
		},
	};
};

export type FilesPanelController = ReturnType<typeof createFilesPanel>;
