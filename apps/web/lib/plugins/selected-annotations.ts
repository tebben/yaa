import type { Disposable } from "@yaa/contracts/protocol";
import type { AnnotationSelection } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";

type Listener = (selection: AnnotationSelection | undefined) => void;

// The annotation each worktree's views have selected, which the review panel
// and the editor follow (docs/spec/14-review.md).
export const createSelectedAnnotations = () => {
	const selected = new Map<string, AnnotationSelection>();
	const listeners = new Map<string, Set<Listener>>();
	return {
		select(worktree: string, selection: AnnotationSelection) {
			selected.set(worktree, selection);
			untrack(() => {
				for (const listener of listeners.get(worktree) ?? []) {
					listener(selection);
				}
			});
		},
		// Calls `listener` with it at once, and each time a view selects one.
		watch(worktree: string, listener: Listener): Disposable {
			const watching = listeners.get(worktree) ?? new Set();
			listeners.set(worktree, watching);
			const entry: Listener = (selection) => listener(selection);
			watching.add(entry);
			entry(selected.get(worktree));
			return {
				dispose() {
					watching.delete(entry);
				},
			};
		},
	};
};

export type SelectedAnnotations = ReturnType<typeof createSelectedAnnotations>;
