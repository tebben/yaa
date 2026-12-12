import type { Marked } from "@yaa/contracts/kb";

// The markers FTS5's highlight() puts round a match; control characters no
// text a person writes contains.
export const MARK_OPEN = "\u0002";
export const MARK_CLOSE = "\u0003";

// The words of a query, as FTS5's unicode61 tokenizer would split them.
export const queryTerms = (query: string): string[] =>
	query.match(/[\p{L}\p{N}_]+/gu) ?? [];

// An FTS5 query for the words: each quoted, so nothing the user types is
// read as syntax, all of them required (`and`) or any (`or`). The last word
// also matches as a prefix, for a query typed as you go.
export const matchExpression = (
	terms: readonly string[],
	join: "and" | "or",
): string | null => {
	if (terms.length === 0) return null;
	return terms
		.map((term, index) =>
			index === terms.length - 1 ? `"${term}"*` : `"${term}"`,
		)
		.join(join === "and" ? " " : " OR ");
};

// A highlighted text into plain text and the ranges that matched.
export const parseMarks = (highlighted: string): Marked => {
	const marks: [number, number][] = [];
	let text = "";
	let start = -1;
	for (const character of highlighted) {
		if (character === MARK_OPEN) start = text.length;
		else if (character === MARK_CLOSE) {
			if (start >= 0) marks.push([start, text.length]);
			start = -1;
		} else text += character;
	}
	return { text, marks };
};

// A window of a marked text round its first match, at most `length` long,
// cut at spaces, with an ellipsis where it was cut.
export const cropMarked = (marked: Marked, length: number): Marked => {
	const { text, marks } = marked;
	if (text.length <= length) return marked;
	const first = marks[0]?.[0] ?? 0;
	let start = Math.max(0, first - Math.floor(length / 4));
	if (start > 0) {
		const space = text.indexOf(" ", start);
		start = space === -1 || space > first ? start : space + 1;
	}
	let end = Math.min(text.length, start + length);
	if (end < text.length) {
		const space = text.lastIndexOf(" ", end);
		if (space > start) end = space;
	}
	const prefix = start > 0 ? "…" : "";
	const suffix = end < text.length ? "…" : "";
	const shift = prefix.length - start;
	return {
		text: `${prefix}${text.slice(start, end)}${suffix}`,
		marks: marks
			.filter(([from, to]) => from >= start && to <= end)
			.map(([from, to]) => [from + shift, to + shift]),
	};
};
