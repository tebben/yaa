import { errorMessage } from "@yaa/contracts/errors";
import type { CommitFile, GitStash } from "@yaa/contracts/git";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { SvelteMap } from "svelte/reactivity";

// A stash's file among the list's rows.
export const stashFileKey = (file: CommitFile) => `${file.commit}/${file.path}`;

// The repository's stashes in the panel, folded at first, and the files of
// the unfolded ones.
export const createStashes = (
	panel: PanelContext,
	branch: () => string | null | undefined,
	fail: (problem: string) => void,
) => {
	let stashes = $state.raw<readonly GitStash[]>([]);
	let open = $state(false);
	let all = $state(false);
	// The unfolded stashes' files; a stash never changes.
	const files = new SvelteMap<string, readonly CommitFile[]>();
	const here = $derived(stashes.filter((stash) => stash.branch === branch()));

	return {
		read(next: readonly GitStash[]) {
			stashes = next;
		},
		get shown() {
			return all ? stashes : here;
		},
		get open() {
			return open;
		},
		toggle() {
			open = !open;
		},
		// Every branch's stashes, not only this one's.
		get all() {
			return all;
		},
		// Unfolds on showing all, which the palette asks for while the section
		// may be folded or not there at all.
		toggleAll() {
			all = !all;
			if (all) open = true;
		},
		filesOf: (hash: string) => files.get(hash),
		toggleStash(hash: string) {
			if (files.delete(hash)) return;
			panel.git.stashFiles(hash).then(
				(found) => files.set(hash, found),
				(error: unknown) => fail(errorMessage(error)),
			);
		},
	};
};

export type Stashes = ReturnType<typeof createStashes>;
