import { errorMessage } from "@yaa/contracts/errors";
import type { DirEntry } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { buildTree, type Listing } from "./file-tree.ts";

// A worktree's files as the backend last listed them, kept up to date.
export const createFileListing = ({ git, files, storage }: PanelContext) => {
	let listing = $state.raw<Listing>();
	// The entries of the lazy folders opened so far.
	let loaded = $state.raw<ReadonlyMap<string, readonly DirEntry[]>>(new Map());
	let showIgnored = $state(false);
	let showIgnoredDirty = false;
	// Why the list may be wrong or out of date, until the next read.
	let problem = $state<string>();
	// Why the last thing the panel tried failed, until it tries the next.
	let failure = $state<string>();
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
			showIgnored ? git.ignored() : [],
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
	let reading: Promise<void> | undefined;
	let again = false;
	const refresh = (): Promise<void> => {
		if (reading !== undefined) {
			again = true;
			return reading;
		}
		reading = (async () => {
			try {
				do {
					again = false;
					await read();
				} while (again);
			} catch (error) {
				problem = errorMessage(error);
			} finally {
				reading = undefined;
			}
		})();
		return reading;
	};

	const watching = files.watch(() => void refresh());
	void storage
		.get("showIgnored")
		.then(
			(stored) => {
				if (!showIgnoredDirty && stored === true) showIgnored = true;
			},
			() => undefined,
		)
		.then(() => refresh());

	return {
		// Undefined until the first listing arrives.
		get tree() {
			return tree;
		},
		get problem() {
			return failure ?? problem;
		},
		get showIgnored() {
			return showIgnored;
		},
		toggleIgnored() {
			showIgnored = !showIgnored;
			showIgnoredDirty = true;
			void storage
				.set("showIgnored", showIgnored || undefined)
				.catch(() => undefined);
			void refresh();
		},
		refresh,
		// Shows why something the panel tried failed.
		report(error: unknown) {
			failure = errorMessage(error);
		},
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
	};
};

export type FileListing = ReturnType<typeof createFileListing>;
