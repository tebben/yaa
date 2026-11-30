import type { Disposable } from "@yaa/contracts/protocol";
import { untrack } from "svelte";

type Listener = (path: string | undefined) => void;

// The file each worktree's editor has on screen, for the views that follow
// it. `by` stands for the panel that says so, so one that closes takes back
// only what it said itself.
export const createShownFiles = () => {
	const shown = new Map<string, { path: string; by: object }>();
	const listeners = new Map<string, Set<Listener>>();

	const show = (worktree: string, path: string | undefined, by: object) => {
		const before = shown.get(worktree);
		if (path === undefined) {
			if (before?.by !== by) return;
			shown.delete(worktree);
		} else shown.set(worktree, { path, by });
		// A panel may say it from an effect, which must not come to depend on
		// what the listeners read.
		untrack(() => {
			for (const listener of listeners.get(worktree) ?? []) listener(path);
		});
	};

	return {
		show,
		// Calls `listener` with it at once, and each time a panel says it.
		watch(worktree: string, listener: Listener): Disposable {
			const watching = listeners.get(worktree) ?? new Set();
			listeners.set(worktree, watching);
			// Its own function, so one listener passed twice counts twice.
			const entry: Listener = (path) => listener(path);
			watching.add(entry);
			entry(shown.get(worktree)?.path);
			return {
				dispose() {
					watching.delete(entry);
				},
			};
		},
	};
};

export type ShownFiles = ReturnType<typeof createShownFiles>;
