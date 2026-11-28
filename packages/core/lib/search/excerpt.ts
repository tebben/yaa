import type { TextMatch } from "@yaa/contracts/text-search";

type Span = TextMatch["ranges"][number];

// The longest part of a line a result row gets, and the most of it that comes
// before the first match, which a narrow row still has room for.
const LENGTH = 200;
const BEFORE = 20;
const CUT = "…";

// Moves an index off the second half of a surrogate pair.
const whole = (line: string, index: number) =>
	/[\udc00-\udfff]/.test(line.charAt(index)) ? index - 1 : index;

// The part of a line a result row shows: from its first character that is
// not indentation, or from a little before a first match that is further in,
// with `…` where it is cut. `highlights` are the ranges inside it.
export const excerptOf = (
	line: string,
	ranges: readonly Span[],
): Pick<TextMatch, "excerpt" | "highlights"> => {
	const first = ranges[0]?.start ?? 0;
	const indent = Math.min(line.length - line.trimStart().length, first);
	const start = first - indent > BEFORE ? whole(line, first - BEFORE) : indent;
	const end =
		line.length - start > LENGTH ? whole(line, start + LENGTH) : line.length;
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
