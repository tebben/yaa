import { errorMessage } from "@yaa/contracts/errors";
import type { DirEntry } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { coalesce, createStoredValue } from "@yaa/ui";
import { buildTree, type Listing } from "./file-tree.ts";

// A worktree's files as the backend last listed them, kept up to date.
export const createFileListing = ({ git, files, storage }: PanelContext) => {
	let listing = $state.raw<Listing>();
	// The entries of the lazy folders opened so far.
	let loaded = $state.raw<ReadonlyMap<string, readonly DirEntry[]>>(new Map());
	// Why the list may be wrong or out of date, until the next read.
	let problem = $state<string>();
	// Why the last thing the panel tried failed, until it tries the next.
	let failure = $state<string>();
	const report = (error: unknown) => {
		failure = errorMessage(error);
	};
	const showIgnored = createStoredValue(storage, "showIgnored", {
		initial: false,
		parse: (stored) => (stored === true ? true : undefined),
		format: (value) => value || undefined,
		failed: report,
	});
	const tree = $derived(listing && buildTree(listing, loaded));

	const read = async () => {
		// Watching first, so a change while listing is not missed.
		const unwatched = await watching.started().then(
			() => undefined,
			(error: unknown) => `Not updating on changes: ${errorMessage(error)}`,
		);
		const [listed, changes, ignored] = await Promise.all([
			git.files(),
			git.changes(),
			showIgnored.value ? git.ignored() : [],
		]);
		const next = { ...listed, changes, ignored };
		// A folder that is gone since it was opened drops out.
		const opened = new Set(loaded.keys());
		const folders = await Promise.all(
			[...opened].map((path) =>
				files.readDir(path).then(
					(entries) => [[path, entries] as const],
					() => [],
				),
			),
		);
		listing = next;
		// One opened while this was reading keeps what it read.
		loaded = new Map([
			...[...loaded].filter(([path]) => !opened.has(path)),
			...folders.flat(),
		]);
		problem = unwatched;
	};

	// One read at a time; changes during it lead to one more.
	const refresh = coalesce(read, (error) => {
		problem = errorMessage(error);
	});

	const watching = files.watch(() => void refresh());
	void showIgnored.read.then(() => refresh());

	return {
		// Undefined until the first listing arrives.
		get tree() {
			return tree;
		},
		get problem() {
			return failure ?? problem;
		},
		get showIgnored() {
			return showIgnored.value;
		},
		toggleIgnored() {
			showIgnored.value = !showIgnored.value;
			void refresh();
		},
		refresh,
		// Shows why something the panel tried failed.
		report,
		// Reads a lazy folder that is being opened.
		async load(path: string) {
			failure = undefined;
			try {
				const entries = await files.readDir(path);
				loaded = new Map(loaded).set(path, entries);
			} catch (error) {
				failure = errorMessage(error);
			}
		},
		// Each resolves once the list shows the change, or rejects with why it
		// was refused.
		async create(path: string) {
			failure = undefined;
			await files.create(path);
			await refresh();
		},
		async rename(from: string, to: string) {
			failure = undefined;
			await files.rename(from, to);
			await refresh();
		},
		async remove(path: string) {
			failure = undefined;
			await files.remove(path);
			await refresh();
		},
		// Resolves with the paths the pasted files got.
		async paste(folder: string) {
			failure = undefined;
			const pasted = await files.paste(folder);
			await refresh();
			return pasted;
		},
	};
};

export type FileListing = ReturnType<typeof createFileListing>;
