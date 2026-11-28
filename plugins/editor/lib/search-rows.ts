// What a search result row shows, and which row to select (docs/spec/07-editor-files-terminal.md).
import type { TextMatch } from "@yaa/contracts/text-search";

const CUT = "…";

// The path with its middle folders cut to `…` when it is longer than
// `length`: the first folder, then as many of the last names as fit, the file
// name at least.
export const shortPath = (path: string, length: number): string => {
	const names = path.split("/");
	if (path.length <= length || names.length < 3) return path;
	const [first, ...rest] = names;
	let kept = rest.slice(-1);
	for (let from = rest.length - 2; from > 0; from -= 1) {
		const longer = rest.slice(from);
		if (`${first}/${CUT}/${longer.join("/")}`.length > length) break;
		kept = longer;
	}
	return `${first}/${CUT}/${kept.join("/")}`;
};

export type Part = { text: string; marked: boolean };

// The excerpt in order, as the parts that are highlighted and the parts
// between them.
export const highlightParts = (
	excerpt: string,
	highlights: TextMatch["highlights"],
): Part[] => {
	const parts: Part[] = [];
	let at = 0;
	const push = (end: number, marked: boolean) => {
		if (end > at) parts.push({ text: excerpt.slice(at, end), marked });
		at = Math.max(at, end);
	};
	for (const { start, end } of highlights) {
		push(start, false);
		push(end, true);
	}
	push(excerpt.length, false);
	return parts;
};

export type MatchPlace = Pick<TextMatch, "path" | "line">;

// The row of the kept place, or the first when it is not among the matches.
export const indexOfPlace = (
	matches: readonly MatchPlace[],
	place: MatchPlace | null,
): number => {
	if (place === null) return 0;
	const found = matches.findIndex(
		({ path, line }) => path === place.path && line === place.line,
	);
	return Math.max(found, 0);
};
