import { clearMarks, findRanges, markRanges } from "./find-ranges.svelte.ts";

// What a viewer's find bar searches: the document as its view shows it.
// `search` resolves to how many matches there are; `show` marks one and
// scrolls it into view; `first` is the first match on or after a page.
export type Finder = {
	search(query: string): Promise<number>;
	show(index: number): Promise<void>;
	first(page: number): number;
	clear(): void;
};

// Finds in the text of an element, such as Markdown or code.
export const domFinder = (root: () => HTMLElement | undefined): Finder => {
	let ranges: Range[] = [];
	return {
		async search(query) {
			const element = root();
			ranges = element === undefined ? [] : findRanges(element, query);
			markRanges(ranges, ranges[0]);
			return ranges.length;
		},
		async show(index) {
			const range = ranges[index];
			markRanges(ranges, range);
			range?.startContainer.parentElement?.scrollIntoView({ block: "center" });
		},
		first: () => 0,
		clear() {
			ranges = [];
			clearMarks();
		},
	};
};
