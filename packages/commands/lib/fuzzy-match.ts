import {
	type FuzzyMatch,
	foldCase,
	normalizeQuery,
	score,
} from "./fuzzy-score.ts";

// How well `text` matches `query`, case and spaces in the query ignored:
// higher is better, 0 for an empty query, undefined for no match.
export const fuzzyFind = (
	query: string,
	text: string,
): FuzzyMatch | undefined => score(normalizeQuery(query), text, foldCase(text));

// The items whose label matches `query`, best first; ties keep their order.
// An empty query keeps all.
export const fuzzyMatch = <T>(
	query: string,
	items: readonly T[],
	label: (item: T) => string,
): T[] =>
	items
		.flatMap((item) => {
			const found = fuzzyFind(query, label(item));
			return found ? [{ item, score: found.score }] : [];
		})
		.sort((a, b) => b.score - a.score)
		.map((entry) => entry.item);
