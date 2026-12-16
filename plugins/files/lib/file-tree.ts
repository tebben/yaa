import { matchPaths } from "@yaa/commands/fuzzy-match";
import type {
	DirEntry,
	GitChange,
	GitFiles,
} from "@yaa/contracts/worktree-files";

// The tree the panel shows, from what the backend lists.

export type Listing = GitFiles & {
	// Ignored files and folders, a folder ending with `/`; empty while they
	// are hidden.
	ignored: readonly string[];
	changes: readonly GitChange[];
};

export type FileStatus =
	| "modified"
	| "added"
	| "renamed"
	| "untracked"
	| "conflicted";

// What a folder's dot tells of the changes in it.
export type FolderChange = FileStatus | "deleted";

// Of the changes in a folder, the one its dot shows: the first in this list.
const FOLDER_CHANGES: readonly FolderChange[] = [
	"conflicted",
	"deleted",
	"modified",
	"renamed",
	"added",
	"untracked",
];

export type FileNode = {
	path: string;
	name: string;
	folder: boolean;
	ignored: boolean;
	// A folder git does not list the files of: its entries are read when it
	// is expanded.
	lazy: boolean;
	status: FileStatus | undefined;
	// For a folder with a changed file somewhere in it, a deleted one
	// included: the change its dot shows.
	changed: FolderChange | undefined;
};

// Each folder's entries by its path, "" being the top; folders first, then
// by name.
export type FileTree = ReadonlyMap<string, readonly FileNode[]>;

// A node as the list shows it: how deep it sits, and whether it is open.
export type Row = FileNode & {
	label: string;
	depth: number;
	expanded: boolean;
	// For a row of the filter's matches: the characters of the path that
	// matched.
	positions?: readonly number[];
};

export const parentOf = (path: string): string =>
	path.slice(0, Math.max(path.lastIndexOf("/"), 0));

// The folder a row stands for: a folder's own path, or the folder a file is
// in. The worktree's folder, "", when no row is selected.
export const folderOf = (row: Row | undefined): string =>
	row?.folder === true ? row.path : parentOf(row?.path ?? "");

// The folders a path is in, the outermost first.
export const ancestors = (path: string): string[] => {
	const parent = parentOf(path);
	return parent === "" ? [] : [...ancestors(parent), parent];
};

const statusOf = ({ staged, unstaged }: GitChange): FileStatus | undefined => {
	if (unstaged === "unmerged") return "conflicted";
	if (unstaged === "untracked") return "untracked";
	if (staged === "added" || staged === "copied") return "added";
	if (staged === "renamed" || unstaged === "renamed") return "renamed";
	if (staged === "deleted" || unstaged === "deleted") return undefined;
	return "modified";
};

const statuses = (changes: readonly GitChange[]) => {
	const found = new Map<string, FileStatus>();
	// Files the index still lists and the folder no longer holds.
	const deleted = new Set<string>();
	for (const change of changes) {
		if (change.unstaged === "deleted") deleted.add(change.path);
		else {
			// A file taken out of the index and kept is listed twice; being
			// untracked says more.
			const status = statusOf(change);
			if (status !== undefined) found.set(change.path, status);
		}
	}
	const changed = new Map<string, FolderChange>();
	const mark = (path: string, change: FolderChange) => {
		for (const folder of ancestors(path)) {
			const shown = changed.get(folder);
			if (
				shown === undefined ||
				FOLDER_CHANGES.indexOf(change) < FOLDER_CHANGES.indexOf(shown)
			) {
				changed.set(folder, change);
			}
		}
	};
	// A change without a status took the file away.
	for (const { path } of changes) mark(path, found.get(path) ?? "deleted");
	return { found, deleted, changed };
};

const byKindThenName = (a: FileNode, b: FileNode) =>
	Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name);

// `loaded` holds the entries read for the lazy folders opened so far.
export const buildTree = (
	{ files, folders, ignored, changes }: Listing,
	loaded: ReadonlyMap<string, readonly DirEntry[]>,
): FileTree => {
	const { found, deleted, changed } = statuses(changes);
	const nodes = new Map<string, FileNode>();
	const add = (
		path: string,
		kind: { folder: boolean; ignored: boolean; lazy: boolean },
	) => {
		for (const folder of ancestors(path)) {
			if (!nodes.has(folder)) {
				add(folder, { folder: true, ignored: false, lazy: false });
			}
		}
		if (nodes.has(path)) return;
		nodes.set(path, {
			...kind,
			path,
			name: path.slice(path.lastIndexOf("/") + 1),
			status: found.get(path),
			changed: changed.get(path),
		});
	};

	for (const path of files) {
		if (!deleted.has(path)) {
			add(path, { folder: false, ignored: false, lazy: false });
		}
	}
	for (const path of folders) {
		add(path, { folder: true, ignored: false, lazy: true });
	}
	for (const entry of ignored) {
		const folder = entry.endsWith("/");
		add(folder ? entry.slice(0, -1) : entry, {
			folder,
			ignored: true,
			lazy: folder,
		});
	}
	// Parents come before the folders read inside them, as paths sort.
	for (const [parent, entries] of [...loaded].sort(([a], [b]) =>
		a.localeCompare(b),
	)) {
		const within = nodes.get(parent);
		if (within?.lazy !== true) continue;
		for (const { name, folder } of entries) {
			add(`${parent}/${name}`, {
				folder,
				ignored: within.ignored,
				lazy: folder,
			});
		}
	}

	const tree = new Map<string, FileNode[]>();
	for (const node of nodes.values()) {
		const parent = parentOf(node.path);
		const siblings = tree.get(parent);
		if (siblings === undefined) tree.set(parent, [node]);
		else siblings.push(node);
	}
	for (const siblings of tree.values()) siblings.sort(byKindThenName);
	return tree;
};

// The rows on screen: the top entries, and those of every expanded folder.
export const visibleRows = (
	tree: FileTree,
	expanded: ReadonlySet<string>,
	folder = "",
	depth = 0,
): Row[] =>
	(tree.get(folder) ?? []).flatMap((node) => {
		const open = node.folder && expanded.has(node.path);
		const row = { ...node, label: node.name, depth, expanded: open };
		return open
			? [row, ...visibleRows(tree, expanded, node.path, depth + 1)]
			: [row];
	});

// An open folder held at the top of the list while what it holds scrolls under
// it: its index in the rows, and how far below the list's top it is drawn, in
// rows.
export type StickyRow = { index: number; top: number };

// The open folders whose own rows have scrolled up past the place they would
// be held at while some of what they hold is still in view, outermost first;
// at most `limit` of them. `at` is how far the list is scrolled, in rows. As
// the end of a folder scrolls under its row, the row moves up with it.
export const stickyRows = (
	rows: readonly Row[],
	at: number,
	limit: number,
): StickyRow[] => {
	const sticky: StickyRow[] = [];
	for (let depth = 0; depth < limit; depth++) {
		// Where the row held at this depth would be, in the list.
		const place = at + depth;
		let index = Math.floor(place);
		const under = rows[index];
		if (under === undefined || under.depth < depth) break;
		if (under.depth === depth) {
			// A folder held where it already is needs no copy.
			if (!under.expanded || index === place) break;
		} else {
			while ((rows[index]?.depth ?? depth) > depth) index--;
		}
		let end = index;
		while ((rows[end + 1]?.depth ?? depth) > depth) end++;
		if (end === index) break;
		sticky.push({ index, top: Math.min(depth, end - at) });
	}
	return sticky;
};

// The files whose path matches the query, best first, as a flat list; at most
// `limit` of them. Ignored folders that have not been opened hold none.
export const filterFiles = (
	tree: FileTree,
	query: string,
	limit: number,
): Row[] =>
	matchPaths(
		query,
		[...tree.values()].flat().filter((node) => !node.folder),
		(node) => node.path,
	)
		.slice(0, limit)
		.map(({ item, positions }) => ({
			...item,
			label: item.path,
			depth: 0,
			expanded: false,
			positions,
		}));
