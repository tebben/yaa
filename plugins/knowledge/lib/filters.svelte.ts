import type { DocumentKind } from "@yaa/contracts/kb";
import {
	NO_SELECTION,
	type Selection,
	type Since,
	selectionFilter,
	toggled,
} from "../format.ts";

// The filters picked for a list of documents or results; `onChange` runs
// after each pick.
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
		filter: () => selectionFilter(selection, Date.now()),
		get active() {
			return (
				selection.kinds.length +
					selection.languages.length +
					selection.tags.length +
					selection.sources.length >
					0 || selection.since !== "any"
			);
		},
		toggleKind: (kind: DocumentKind) =>
			pick({ ...selection, kinds: toggled(selection.kinds, kind) }),
		toggleLanguage: (language: string) =>
			pick({
				...selection,
				languages: toggled(selection.languages, language),
			}),
		toggleTag: (tag: string) =>
			pick({ ...selection, tags: toggled(selection.tags, tag) }),
		toggleSource: (source: number) =>
			pick({ ...selection, sources: toggled(selection.sources, source) }),
		setSince: (since: Since) => pick({ ...selection, since }),
		clear: () => pick({ ...NO_SELECTION }),
		// Forgets the picks without running `onChange`, as when the list
		// they narrowed is left.
		reset() {
			selection = { ...NO_SELECTION };
		},
	};
};

export type Filters = ReturnType<typeof createFilters>;
