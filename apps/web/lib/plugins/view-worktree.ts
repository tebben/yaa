import type { Disposable } from "@yaa/contracts/protocol";
import type { TextMatch } from "@yaa/contracts/text-search";
import type {
	ViewFiles,
	ViewGit,
	ViewSearch,
	ViewStorage,
} from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

type ViewWorktreeOptions = {
	plugin: string;
	worktree: string;
	// Disposes what the view leaves registered when it closes.
	track(disposable: Disposable): Disposable;
};

export type ViewWorktree = {
	git: ViewGit;
	files: ViewFiles;
	search: ViewSearch;
	storage: ViewStorage;
};

// What views ask core about their worktrees: git, files, search and the
// plugin's storage. Core watches a worktree once, however many views listen.
// The views of a worktree that is not on screen hear of its changes once it
// is again, so an agent working in the background keeps no hidden panel
// reading.
export const createViewWorktrees = ({ client, onRestart }: CoreConnection) => {
	const listeners = new Map<string, Set<() => void>>();
	let shown: ReadonlySet<string> = new Set();
	// Worktrees that changed while not on screen.
	const missed = new Set<string>();
	const changed = (worktree: string) => {
		if (!shown.has(worktree)) {
			if (listeners.has(worktree)) missed.add(worktree);
			return;
		}
		for (const listener of listeners.get(worktree) ?? []) listener();
	};
	client.subscribe("files.changed", ({ worktree }) => changed(worktree));
	// Where a running search's matches go, by the number it was sent under.
	const searches = new Map<number, (matches: TextMatch[]) => void>();
	let searchCount = 0;
	client.subscribe("search.matches", ({ search, matches }) =>
		searches.get(search)?.(matches),
	);
	// A core that started again watches nothing and may have missed changes.
	onRestart(() => {
		for (const worktree of listeners.keys()) {
			client.request("files.watch", { worktree }).then(
				() => changed(worktree),
				// The view's next read says what is wrong with the worktree.
				() => changed(worktree),
			);
		}
	});

	// Resolves once core watches the worktree for the listener.
	const watch = async (
		worktree: string,
		listener: () => void,
	): Promise<Disposable> => {
		const watching = listeners.get(worktree) ?? new Set();
		listeners.set(worktree, watching);
		// Its own function, so one listener passed twice counts twice.
		const entry = () => listener();
		watching.add(entry);
		const dispose = () => {
			if (!watching.delete(entry) || watching.size > 0) return;
			listeners.delete(worktree);
			missed.delete(worktree);
			client.request("files.unwatch", { worktree }).catch(() => {
				// The core went away, and its watches with it.
			});
		};
		try {
			await client.request("files.watch", { worktree });
		} catch (error) {
			dispose();
			throw error;
		}
		return { dispose };
	};

	// The worktrees whose views are on screen now.
	const show = (worktrees: ReadonlySet<string>) => {
		shown = worktrees;
		for (const worktree of missed) {
			if (!shown.has(worktree)) continue;
			missed.delete(worktree);
			changed(worktree);
		}
	};

	const view = ({
		plugin,
		worktree,
		track,
	}: ViewWorktreeOptions): ViewWorktree => {
		const at = { worktree };
		return {
			git: {
				files: () => client.request("git.files", at),
				ignored: async () => (await client.request("git.ignored", at)).paths,
				ignoredFiles: () => client.request("git.ignoredFiles", at),
				lastChange: async (path) =>
					(await client.request("git.lastChange", { worktree, path })).change,
				changes: async () => (await client.request("git.changes", at)).changes,
				read: (source, path) =>
					client.request("git.read", { worktree, source, path }),
				state: () => client.request("git.state", at),
				run: (run) => client.request("git.run", { worktree, run }),
				async cancel() {
					await client.request("git.cancel", at);
				},
				watchTask: (listener) =>
					track(
						client.subscribe("git.task", (sent) => {
							if (sent.worktree === worktree) listener(sent.task);
						}),
					),
				branches: () => client.request("git.branches", at),
				stashes: async () => (await client.request("git.stashes", at)).stashes,
				stashFiles: async (stash) =>
					(await client.request("git.stashFiles", { worktree, stash })).files,
				log: (scope, limit) =>
					client.request("git.log", { worktree, scope, limit }),
				details: (commit) =>
					client.request("git.details", { worktree, commit }),
				async change(action, section, paths) {
					await client.request("git.change", {
						worktree,
						action,
						section,
						paths: [...paths],
					});
				},
				async commit(message) {
					await client.request("git.commit", { worktree, message });
				},
				generateMessage: async (hint) =>
					(await client.request("git.generateMessage", { worktree, hint }))
						.message,
				branchChanges: (target) =>
					client.request("git.branchChanges", {
						worktree,
						...(target === undefined ? {} : { target }),
					}),
				branchSubjects: async (target) =>
					(await client.request("git.branchSubjects", { worktree, target }))
						.subjects,
				generateRequest: (target, hint) =>
					client.request("git.generateRequest", { worktree, target, hint }),
			},
			files: {
				readDir: async (path) =>
					(await client.request("files.readDir", { worktree, path })).entries,
				read: (path) => client.request("files.read", { worktree, path }),
				readBytes: (path) =>
					client.request("files.readBytes", { worktree, path }),
				fetchImage: (url) => client.request("files.fetchImage", { url }),
				write: (path, text, version) =>
					client.request("files.write", { worktree, path, text, version }),
				async create(path) {
					await client.request("files.create", { worktree, path });
				},
				async rename(from, to) {
					await client.request("files.rename", { worktree, from, to });
				},
				async remove(path) {
					await client.request("files.remove", { worktree, path });
				},
				paste: async (path) =>
					(await client.request("files.paste", { worktree, path })).paths,
				async reveal(path) {
					await client.request("files.reveal", { worktree, path });
				},
				watch(listener) {
					let held: Disposable | undefined;
					let starting: Promise<void> | undefined;
					let disposed = false;
					const registration = track({
						dispose() {
							disposed = true;
							held?.dispose();
						},
					});
					return {
						dispose: () => registration.dispose(),
						started() {
							starting ??= watch(worktree, listener).then(
								(watching) => {
									if (disposed) watching.dispose();
									else held = watching;
								},
								(error: unknown) => {
									starting = undefined;
									throw error;
								},
							);
							return starting;
						},
					};
				},
			},
			search: {
				text: async (query, onMatches) => {
					searchCount += 1;
					const search = searchCount;
					searches.set(search, onMatches);
					try {
						return await client.request("search.text", {
							plugin,
							worktree,
							search,
							query,
						});
					} finally {
						searches.delete(search);
					}
				},
			},
			storage: {
				async get(key) {
					const { value } = await client.request("storage.get", {
						plugin,
						worktree,
						key,
					});
					return value === null ? undefined : JSON.parse(value);
				},
				async set(key, value) {
					await client.request("storage.set", {
						plugin,
						worktree,
						key,
						value: value === undefined ? null : JSON.stringify(value),
					});
				},
			},
		};
	};

	return { view, show };
};

export type ViewWorktrees = ReturnType<typeof createViewWorktrees>["view"];
