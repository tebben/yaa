import type { JumpRect, JumpText } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";

type Line = { view: editor.ICodeEditor; number: number; text: string };

// The lines Monaco shows, folded ones left out, each once.
const shownLines = (view: editor.ICodeEditor): Line[] => {
	const model = view.getModel();
	if (model === null) return [];
	const numbers = new Set<number>();
	for (const range of view.getVisibleRanges()) {
		for (let at = range.startLineNumber; at <= range.endLineNumber; at++) {
			numbers.add(at);
		}
	}
	return [...numbers].map((number) => ({
		view,
		number,
		text: model.getLineContent(number),
	}));
};

// Where a column of a line is drawn, in the window; undefined outside the
// text area, as scrolled sideways, or in an inline diff's original side,
// which shows only its line numbers.
const place = (
	view: editor.ICodeEditor,
	lineNumber: number,
	column: number,
) => {
	const node = view.getDomNode();
	const at = view.getScrolledVisiblePosition({ lineNumber, column });
	if (node === null || at === null) return undefined;
	const { contentLeft, contentWidth } = view.getLayoutInfo();
	if (at.left < contentLeft || at.left >= contentLeft + contentWidth) {
		return undefined;
	}
	const box = node.getBoundingClientRect();
	return { left: box.left + at.left, top: box.top + at.top, height: at.height };
};

const rectOf = (
	{ view, number }: Line,
	start: number,
	end: number,
): JumpRect | undefined => {
	const from = place(view, number, start + 1);
	if (from === undefined) return undefined;
	// A match that wraps onto the next row is as wide as its first letter's
	// width times its length.
	const to = place(view, number, end + 1);
	const next = place(view, number, start + 2);
	const width =
		to !== undefined && to.top === from.top
			? to.left - from.left
			: ((next?.left ?? from.left) - from.left) * (end - start);
	return { left: from.left, top: from.top, width, height: from.height };
};

// What flash jump reads of Monaco editors, such as a diff's two sides: their
// lines on screen, and a jump puts the cursor at the match's start.
export const editorJumpText = (
	views: readonly editor.ICodeEditor[],
): JumpText => {
	const lines = views.flatMap(shownLines);
	const lineAt = (index: number) => lines[index];
	return {
		lines: lines.map((line) => line.text),
		rect(index, start, end) {
			const line = lineAt(index);
			return line && rectOf(line, start, end);
		},
		jump(index, start) {
			const line = lineAt(index);
			if (line === undefined) return;
			line.view.setPosition({ lineNumber: line.number, column: start + 1 });
			line.view.focus();
		},
		cursor() {
			const view = views.find((one) => one.hasTextFocus()) ?? views[0];
			const at = view?.getPosition();
			if (view === undefined || at === null || at === undefined) {
				return undefined;
			}
			const shown = place(view, at.lineNumber, at.column);
			return shown && { ...shown, width: 2 };
		},
	};
};
