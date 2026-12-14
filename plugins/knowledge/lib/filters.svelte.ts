import type { DocumentKind, DocumentStatus } from "@yaa/contracts/kb";
import {
	NO_SELECTION,
	type Selection,
	selectionFilter,
	toggled,
} from "../format.ts";

// The filters picked for a space's table or its search results, by its
// filter chips; `onChange` runs after each pick.
export const createFilters = (onChange: () => void) => {
	let selection = $state<Selection>({ ...NO_SELECTION });
	const pick = (next: Selection) => {
		selection = next;
		onChange();
	};
	return {
		get selection(): Selection {
			return selection;
		},
		// The filter to send, as of now.
		filter: () => selectionFilter(selection),
		toggleKind: (kind: DocumentKind) =>
			pick({ ...selection, kinds: toggled(selection.kinds, kind) }),
		toggleTag: (tag: string) =>
			pick({ ...selection, tags: toggled(selection.tags, tag) }),
		toggleSource: (source: number) =>
			pick({ ...selection, sources: toggled(selection.sources, source) }),
		toggleStatus: (status: DocumentStatus) =>
			pick({ ...selection, statuses: toggled(selection.statuses, status) }),
		// Shows only the documents in this state, as "1 failed" does.
		only: (status: DocumentStatus) =>
			pick({ ...NO_SELECTION, statuses: [status] }),
		// Forgets the picks without running `onChange`, as when the list
		// they narrowed is left.
		reset() {
			selection = { ...NO_SELECTION };
		},
	};
};

export type Filters = ReturnType<typeof createFilters>;
