import type {
	GitChange,
	GitChangeKind,
	GitSection,
} from "@yaa/contracts/worktree-files";

type RowBase = {
	path: string;
	label: string;
	depth: number;
	// The changed files the row stands for.
	paths: string[];
};

export type FolderRow = RowBase & { folder: true; open: boolean };

export type FileChangeRow = RowBase & {
	folder: false;
	// The folder shown after the name in a list; "" in a tree.
	directory: string;
	status: GitChangeKind;
	originalPath: string | undefined;
};

export type ChangeRow = FolderRow | FileChangeRow;

type Folder = {
	path: string;
	folders: Map<string, Folder>;
	files: FileChangeRow[];
	paths: string[];
};

const emptyFolder = (path: string): Folder => ({
	path,
	folders: new Map(),
	files: [],
	paths: [],
});

const byLabel = (a: { label: string }, b: { label: string }) =>
	a.label.localeCompare(b.label);

// A nested repository's path ends with `/`.
const names = (path: string) => path.replace(/\/$/, "").split("/");

// Keeps the immediate parent folder legible in narrow lists ("a/b/c" -> "…/c").
export const compactFolder = (folder: string): string => {
	const slash = folder.lastIndexOf("/");
	return slash === -1 ? folder : `…/${folder.slice(slash + 1)}`;
};

const fileRows = (
	changes: readonly GitChange[],
	section: GitSection,
): FileChangeRow[] =>
	changes.flatMap((change) => {
		const status = change[section];
		// Conflicted files are listed apart, with what can settle them.
		if (status === null || status === "unmerged") return [];
		const parts = names(change.path);
		return {
			folder: false,
			path: change.path,
			label: parts.at(-1) ?? change.path,
			directory: parts.slice(0, -1).join("/"),
			depth: 0,
			paths: [change.path],
			status,
			originalPath: change.originalPath,
		};
	});

const treeOf = (files: readonly FileChangeRow[]) => {
	const root = emptyFolder("");
	for (const file of files) {
		let folder = root;
		for (const name of names(file.path).slice(0, -1)) {
			let child = folder.folders.get(name);
			if (child === undefined) {
				child = emptyFolder(folder.path ? `${folder.path}/${name}` : name);
				folder.folders.set(name, child);
			}
			child.paths.push(file.path);
			folder = child;
		}
		folder.files.push(file);
	}
	return root;
};

// Folders come before files. A folder that holds only another folder shares
// its row, named by both.
const folderRows = (
	folder: Folder,
	depth: number,
	isOpen: (path: string) => boolean,
): ChangeRow[] => {
	const children = [...folder.folders]
		.map(([name, child]) => {
			let label = name;
			let end = child;
			while (end.files.length === 0 && end.folders.size === 1) {
				for (const [next, only] of end.folders) {
					label = `${label}/${next}`;
					end = only;
				}
			}
			return { label, end };
		})
		.sort(byLabel)
		.flatMap(({ label, end }): ChangeRow[] => {
			const open = isOpen(end.path);
			return [
				{
					folder: true,
					path: end.path,
					label,
					depth,
					paths: end.paths,
					open,
				},
				...(open ? folderRows(end, depth + 1, isOpen) : []),
			];
		});
	return [
		...children,
		...folder.files
			.toSorted(byLabel)
			.map((file) => ({ ...file, directory: "", depth })),
	];
};

// A section's rows, as a flat list of files or as a tree whose closed folders
// hide what is in them.
export const changeRows = (
	changes: readonly GitChange[],
	section: GitSection,
	tree: boolean,
	isOpen: (folder: string) => boolean,
): ChangeRow[] => {
	const files = fileRows(changes, section);
	return tree
		? folderRows(treeOf(files), 0, isOpen)
		: files.sort((a, b) => a.path.localeCompare(b.path));
};
