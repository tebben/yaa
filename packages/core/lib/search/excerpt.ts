import type { TextMatch } from "@yaa/contracts/text-search";

type Span = TextMatch["ranges"][number];

// The longest part of a line a result row gets, and how much of it comes
// before the first match when the line is longer.
const LENGTH = 200;
const BEFORE = 40;
const CUT = "…";

// Moves an index off the second half of a surrogate pair.
const whole = (line: string, index: number) =>
	/[\udc00-\udfff]/.test(line.charAt(index)) ? index - 1 : index;

// The part of a line a result row shows: from its first character that is
// not indentation, or, for a long line, from a little before the first
// match, with `…` where it is cut. `highlights` are the ranges inside it.
export const excerptOf = (
	line: string,
	ranges: readonly Span[],
): Pick<TextMatch, "excerpt" | "highlights"> => {
	const first = ranges[0]?.start ?? 0;
	const indent = Math.min(line.length - line.trimStart().length, first);
	const long = line.length - indent > LENGTH;
	const start = long ? whole(line, Math.max(indent, first - BEFORE)) : indent;
	const end = long
		? whole(line, Math.min(line.length, start + LENGTH))
		: line.length;
	const head = start > indent ? CUT : "";
	const tail = end < line.length ? CUT : "";
	const shift = head.length - start;
	return {
		excerpt: head + line.slice(start, end) + tail,
		highlights: ranges.flatMap((range) => {
			const from = Math.max(range.start, start);
			const to = Math.min(range.end, end);
			return from < to ? [{ start: from + shift, end: to + shift }] : [];
		}),
	};
};
