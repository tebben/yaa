import type { CommitDetails } from "@yaa/contracts/git";
import type { CheckoutContext } from "@yaa/plugin-api/ui";
import { SvelteMap } from "svelte/reactivity";

// The details of the commits the graph has unfolded or shown a card for,
// read once until `forget`, after which a push may have changed them.
export const createCommitDetails = (
	panel: CheckoutContext,
	fail: (reason: unknown) => void,
) => {
	const read = new SvelteMap<string, CommitDetails>();
	const asked = new Set<string>();
	const load = (hash: string) => {
		if (asked.has(hash)) return;
		asked.add(hash);
		panel.git.details(hash).then(
			(details) => read.set(hash, details),
			(error: unknown) => {
				asked.delete(hash);
				fail(error);
			},
		);
	};
	return {
		load,
		get: (hash: string) => read.get(hash),
		// Reads those on screen again, which keep what they show meanwhile.
		forget(shown: readonly string[]) {
			asked.clear();
			for (const hash of shown) load(hash);
		},
	};
};
