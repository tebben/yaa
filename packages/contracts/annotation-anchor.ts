// Finding an annotation's lines in a text that may have changed since. Core
// keeps annotations anchored with it, and a view places them in the text it
// shows (docs/decisions/0071-annotations.md).
import type { AnnotationSnippet } from "./annotations.ts";

// How many lines on each side a snippet keeps.
const CONTEXT = 3;

export const textLines = (text: string): string[] => text.split(/\r?\n/);

// The snippet of lines `startLine` to `endLine`, numbered from 1.
export const snippetAt = (
	lines: readonly string[],
	startLine: number,
	endLine: number,
): AnnotationSnippet => ({
	before: lines.slice(Math.max(startLine - 1 - CONTEXT, 0), startLine - 1),
	lines: lines.slice(startLine - 1, endLine),
	after: lines.slice(endLine, endLine + CONTEXT),
});

const same = (a: string | undefined, b: string | undefined) =>
	a !== undefined && b !== undefined && a.trimEnd() === b.trimEnd();

// A line of brackets and punctuation, which turns up all over a file.
const weak = (line: string) => /^[\s()[\]{}<>;,:]*$/.test(line);

// How many of the snippet's surrounding lines are still around `at`, counted
// outwards from the lines until the first that differs.
const surroundings = (
	{ before, lines, after }: AnnotationSnippet,
	text: readonly string[],
	at: number,
) => {
	let above = 0;
	while (
		above < before.length &&
		same(text[at - 1 - above], before[before.length - 1 - above])
	) {
		above += 1;
	}
	let below = 0;
	while (
		below < after.length &&
		same(text[at + lines.length + below], after[below])
	) {
		below += 1;
	}
	return above + below;
};

// The line the snippet's lines now start at, numbered from 1; undefined when
// they are gone, or where they may be is a guess: in several places, or lines
// that say little in one, with nothing around them as it was. Of equally good
// places the nearest to `near` wins.
export const locate = (
	snippet: AnnotationSnippet,
	text: readonly string[],
	near: number,
): number | undefined => {
	const places: { line: number; score: number }[] = [];
	for (let at = 0; at + snippet.lines.length <= text.length; at += 1) {
		if (snippet.lines.every((line, index) => same(text[at + index], line))) {
			places.push({ line: at + 1, score: surroundings(snippet, text, at) });
		}
	}
	const [best] = places.sort(
		(a, b) =>
			b.score - a.score || Math.abs(a.line - near) - Math.abs(b.line - near),
	);
	if (best === undefined) return undefined;
	const guess =
		best.score === 0 && (places.length > 1 || snippet.lines.every(weak));
	return guess ? undefined : best.line;
};
