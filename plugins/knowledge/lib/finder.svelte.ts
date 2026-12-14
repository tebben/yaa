import { clearMarks, findRanges, markRanges } from "./find-ranges.svelte.ts";

// What a viewer's find bar searches: the document as its view shows it.
// `search` resolves to how many matches there are; `show` marks one and
// scrolls it into view.
export type Finder = {
	search(query: string): Promise<number>;
	show(index: number): Promise<void>;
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
		clear() {
			ranges = [];
			clearMarks();
		},
	};
};
