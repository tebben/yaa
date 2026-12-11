// How a text is indented, read from its lines.

export type Indent = { insertSpaces: boolean; tabSize: number };

// How many lines are read: enough to tell, and no hold-up in a long file.
const READ_LINES = 2000;

// The indentation a text uses, or `fallback` where its lines do not say: tabs
// when more lines start with one than with spaces, else spaces in the step
// most lines move by from the line before.
export const detectIndent = (
	lines: readonly string[],
	fallback: Indent,
): Indent => {
	let tabs = 0;
	let spaces = 0;
	const steps = new Map<number, number>();
	let previous = 0;
	for (const line of lines.slice(0, READ_LINES)) {
		if (line.trim() === "") continue;
		if (line.startsWith("\t")) {
			tabs += 1;
			previous = 0;
			continue;
		}
		const width = line.length - line.trimStart().length;
		if (width > 0) spaces += 1;
		const step = Math.abs(width - previous);
		if (step > 1 && step <= 8) steps.set(step, (steps.get(step) ?? 0) + 1);
		previous = width;
	}
	if (tabs > spaces) return { insertSpaces: false, tabSize: fallback.tabSize };
	const [step] = [...steps].sort((a, b) => b[1] - a[1])[0] ?? [];
	if (spaces === 0 || step === undefined) return fallback;
	return { insertSpaces: true, tabSize: step };
};

// How many columns a line's leading whitespace takes.
export const indentColumns = (line: string, tabSize: number): number => {
	let columns = 0;
	for (const char of line) {
		if (char === " ") columns += 1;
		else if (char === "\t") columns += tabSize - (columns % tabSize);
		else break;
	}
	return columns;
};

// The lines a fold started at `line` (0-based) hides: those after it that are
// indented deeper, blank ones between them included. Undefined when the next
// line with text is not deeper.
export const foldEnd = (
	lineAt: (index: number) => string | undefined,
	line: number,
	tabSize: number,
): number | undefined => {
	const start = lineAt(line);
	if (start === undefined || start.trim() === "") return undefined;
	const depth = indentColumns(start, tabSize);
	let last: number | undefined;
	for (let index = line + 1; ; index += 1) {
		const text = lineAt(index);
		if (text === undefined) break;
		if (text.trim() === "") continue;
		if (indentColumns(text, tabSize) <= depth) break;
		last = index;
	}
	return last;
};

// The lines that enclose `line` (0-based), outermost first: going up, each
// line with text that is indented less than the last one found. At most
// `most` of them, the nearest ones.
export const enclosingLines = (
	lineAt: (index: number) => string | undefined,
	line: number,
	tabSize: number,
	most: number,
): number[] => {
	// A blank line is as deep as the next line with text.
	let from = line;
	while ((lineAt(from) ?? "x").trim() === "") from += 1;
	const text = lineAt(from);
	let depth = text === undefined ? 0 : indentColumns(text, tabSize);
	const found: number[] = [];
	for (let index = line - 1; index >= 0 && depth > 0; index -= 1) {
		const above = lineAt(index) ?? "";
		if (above.trim() === "") continue;
		const columns = indentColumns(above, tabSize);
		if (columns >= depth) continue;
		depth = columns;
		// A line that only closes or opens a block names nothing.
		if (/^[\s)\]}({[]*$/.test(above)) continue;
		found.unshift(index);
	}
	return found.slice(-most);
};
