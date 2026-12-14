import type { DocumentFilter, DocumentSelection } from "@yaa/contracts/kb";
import { SvelteSet } from "svelte/reactivity";
import { rangeBetween } from "../format.ts";

// The documents ticked in a space's list (docs/spec/16-knowledge-base.md,
// Knowledge section): some by hand, a range from the last one ticked, or
// every one the filters keep, those not read yet included. `order` is the
// list as it shows.
export const createDocumentSelection = (order: () => readonly number[]) => {
	const ticked = new SvelteSet<number>();
	let anchor = $state<number | undefined>(undefined);
	let everything = $state(false);
	return {
		has: (id: number) => everything || ticked.has(id),
		// Whether every document the filters keep is ticked.
		get everything() {
			return everything;
		},
		get any() {
			return everything || ticked.size > 0;
		},
		// How many are ticked, of `total` the filters keep.
		count: (total: number) => (everything ? total : ticked.size),
		toggle(id: number) {
			if (everything) {
				everything = false;
				for (const other of order()) ticked.add(other);
			}
			if (ticked.has(id)) ticked.delete(id);
			else ticked.add(id);
			anchor = id;
		},
		// Ticks from the last one ticked to this one.
		extend(id: number) {
			for (const other of rangeBetween(order(), anchor ?? id, id)) {
				ticked.add(other);
			}
			anchor = id;
		},
		all() {
			everything = true;
		},
		clear() {
			ticked.clear();
			everything = false;
			anchor = undefined;
		},
		// What a bulk action acts on.
		of: (space: string, filter: DocumentFilter): DocumentSelection =>
			everything ? { space, filter } : { ids: [...ticked] },
	};
};

export type DocumentSelectionState = ReturnType<typeof createDocumentSelection>;
