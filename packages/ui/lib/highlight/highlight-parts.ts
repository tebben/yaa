// A stretch of a text, from `start` up to `end`, in UTF-16 units.
export type Span = { start: number; end: number };

export type Part = { text: string; marked: boolean };

// The text in order, as the parts the spans mark and the parts between them.
// The spans come in order.
export const highlightParts = (
	text: string,
	spans: readonly Span[],
): Part[] => {
	const parts: Part[] = [];
	let at = 0;
	const push = (end: number, marked: boolean) => {
		if (end > at) parts.push({ text: text.slice(at, end), marked });
		at = Math.max(at, end);
	};
	for (const { start, end } of spans) {
		push(start, false);
		push(end, true);
	}
	push(text.length, false);
	return parts;
};

// The spans that cover the positions, which come in order; neighbours share
// one.
export const positionSpans = (positions: readonly number[]): Span[] => {
	const spans: Span[] = [];
	for (const at of positions) {
		const last = spans.at(-1);
		if (last?.end === at) last.end = at + 1;
		else spans.push({ start: at, end: at + 1 });
	}
	return spans;
};

// The spans as they fall in the piece of the text from `start` up to `end`.
export const sliceSpans = (
	spans: readonly Span[],
	start: number,
	end: number,
): Span[] =>
	spans
		.filter((span) => span.end > start && span.start < end)
		.map((span) => ({
			start: Math.max(span.start, start) - start,
			end: Math.min(span.end, end) - start,
		}));
