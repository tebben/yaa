import { diffArrays } from "diff";

// Replaces `start` to `end`, offsets in the old text, with `text`.
export type TextEdit = { start: number; end: number; text: string };

// Past this many lines removed and added, finding the smallest edits would hold
// up the window, and one edit replaces all that differs. The time grows with the
// square of it: some 50 ms here, a second at 5000.
const MAX_CHANGED_LINES = 1000;

// Each line with its line break.
const lines = (text: string) => text.split(/(?<=\n)/);

const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

// Whether a cut before `at` would split a character or a CRLF.
const splits = (text: string, at: number) =>
	isLowSurrogate(text.charCodeAt(at)) ||
	(text[at] === "\n" && text[at - 1] === "\r");

// The edit that turns `removed`, found at `start`, into `added`, without the
// text both begin and end with.
const narrowed = (start: number, removed: string, added: string): TextEdit => {
	const shortest = Math.min(removed.length, added.length);
	let head = 0;
	while (head < shortest && removed[head] === added[head]) head += 1;
	if (splits(removed, head) || splits(added, head)) head -= 1;
	let tail = 0;
	while (
		tail < shortest - head &&
		removed[removed.length - 1 - tail] === added[added.length - 1 - tail]
	) {
		tail += 1;
	}
	if (
		tail > 0 &&
		(splits(removed, removed.length - tail) ||
			splits(added, added.length - tail))
	) {
		tail -= 1;
	}
	return {
		start: start + head,
		end: start + removed.length - tail,
		text: added.slice(head, added.length - tail),
	};
};

// The edits that turn `before` into `after`, leaving what is the same in
// place, in order and apart from each other. None when the two are equal.
export const textEdits = (before: string, after: string): TextEdit[] => {
	if (before === after) return [];
	const changes = diffArrays(lines(before), lines(after), {
		maxEditLength: MAX_CHANGED_LINES,
	});
	if (changes === undefined) return [narrowed(0, before, after)];
	const edits: TextEdit[] = [];
	// Where in `before` the run of changed lines began, and what it holds.
	let start = 0;
	let removed = "";
	let added = "";
	const flush = () => {
		if (removed !== "" || added !== "") {
			edits.push(narrowed(start, removed, added));
		}
		start += removed.length;
		removed = "";
		added = "";
	};
	for (const change of changes) {
		const text = change.value.join("");
		if (change.removed) removed += text;
		else if (change.added) added += text;
		else {
			flush();
			start += text.length;
		}
	}
	flush();
	return edits;
};
