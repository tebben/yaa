// The stretches of `root`'s text that match `query`, ignoring case, as
// ranges to mark with the CSS highlight API. A match stays within one text
// node, as a PDF's text layer lays a line out in one.
export const findRanges = (root: Node, query: string): Range[] => {
	const needle = query.trim().toLowerCase();
	if (needle === "") return [];
	const ranges: Range[] = [];
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
		const text = (node.textContent ?? "").toLowerCase();
		for (
			let at = text.indexOf(needle);
			at !== -1;
			at = text.indexOf(needle, at + needle.length)
		) {
			const range = document.createRange();
			range.setStart(node, at);
			range.setEnd(node, at + needle.length);
			ranges.push(range);
		}
	}
	return ranges;
};

// How often `query` is in `text`, ignoring case.
export const countIn = (text: string, query: string): number => {
	const needle = query.trim().toLowerCase();
	if (needle === "") return 0;
	const haystack = text.toLowerCase();
	let found = 0;
	for (
		let at = haystack.indexOf(needle);
		at !== -1;
		at = haystack.indexOf(needle, at + needle.length)
	)
		found += 1;
	return found;
};

const ALL = "kb-find";
const CURRENT = "kb-find-current";

// Marks the matches and the current one, through the CSS highlight API;
// the viewer styles ::highlight(kb-find) and ::highlight(kb-find-current).
export const markRanges = (
	ranges: readonly Range[],
	current: Range | undefined,
) => {
	CSS.highlights.set(ALL, new Highlight(...ranges));
	if (current === undefined) CSS.highlights.delete(CURRENT);
	else CSS.highlights.set(CURRENT, new Highlight(current));
};

export const clearMarks = () => {
	CSS.highlights.delete(ALL);
	CSS.highlights.delete(CURRENT);
};
