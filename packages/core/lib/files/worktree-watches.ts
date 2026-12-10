import { errorData, type Logger } from "@yaa/contracts/log";
import type { Machine, TreeWatcher } from "../machine/machine.ts";

export type WorktreeWatches = {
	// Resolves once changes are seen. Watching a watched worktree does
	// nothing more.
	watch(worktree: string): Promise<void>;
	unwatch(worktree: string): void;
	// Unwatches every worktree that is not in `worktrees`.
	keep(worktrees: ReadonlySet<string>): void;
	onChange(listener: (worktree: string) => void): void;
};

type WatchesOptions = {
	// The machine a worktree's folder is on.
	machineAt(dir: string): Pick<Machine, "watchTree">;
	pathOf(worktree: string): string;
	git: {
		gitDirs(dir: string): Promise<{ own: string; common: string }>;
		ignored(dir: string): Promise<string[]>;
	};
	log: Logger;
};

export const createWorktreeWatches = ({
	machineAt,
	pathOf,
	git,
	log,
}: WatchesOptions): WorktreeWatches => {
	const watches = new Map<string, Promise<TreeWatcher>>();
	const listeners = new Set<(worktree: string) => void>();

	const start = async (worktree: string) => {
		const root = pathOf(worktree);
		return machineAt(root).watchTree({
			root,
			gitDirs: await git.gitDirs(root),
			ignored: async () =>
				(await git.ignored(root)).filter((path) => path.endsWith("/")),
			onChange: () => {
				for (const listener of listeners) listener(worktree);
			},
			onError: (error) =>
				log
					.forWorktree(worktree)
					.warn("watching a worktree failed", errorData(error)),
		});
	};

	const unwatch = (worktree: string) => {
		const watch = watches.get(worktree);
		watches.delete(worktree);
		// A watch that failed to start was reported to whoever asked for it.
		watch?.then(
			(watcher) => watcher.close(),
			() => undefined,
		);
	};

	return {
		async watch(worktree) {
			let watch = watches.get(worktree);
			if (watch === undefined) {
				const started = start(worktree);
				watches.set(worktree, started);
				// The next call tries again.
				started.catch(() => {
					if (watches.get(worktree) === started) watches.delete(worktree);
				});
				watch = started;
			}
			await watch;
		},
		unwatch,
		keep(worktrees) {
			for (const worktree of watches.keys()) {
				if (!worktrees.has(worktree)) unwatch(worktree);
			}
		},
		onChange(listener) {
			listeners.add(listener);
		},
	};
};
