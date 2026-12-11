import type { EditorView } from "@codemirror/view";
import type { JumpRect, JumpText } from "@yaa/plugin-api/ui";

type Line = { view: EditorView; from: number; text: string };

// The lines an editor shows, folded ones left out, each once.
const shownLines = (view: EditorView): Line[] => {
	const lines = new Map<number, Line>();
	for (const { from, to } of view.visibleRanges) {
		for (let pos = from; pos <= to; ) {
			const line = view.state.doc.lineAt(pos);
			lines.set(line.from, { view, from: line.from, text: line.text });
			pos = line.to + 1;
		}
	}
	return [...lines.values()];
};

// Where a place in the text is drawn, in the window; undefined outside the
// text area, as scrolled sideways or out of sight.
const place = (view: EditorView, pos: number) => {
	const at = view.coordsAtPos(pos, 1);
	if (at === null) return undefined;
	const area = view.scrollDOM.getBoundingClientRect();
	const left = view.contentDOM.getBoundingClientRect().left;
	if (at.left < Math.max(area.left, left) - 1 || at.left >= area.right) {
		return undefined;
	}
	if (at.top < area.top || at.bottom > area.bottom) return undefined;
	return { left: at.left, top: at.top, height: at.bottom - at.top };
};

const rectOf = (
	{ view, from: line }: Line,
	start: number,
	end: number,
): JumpRect | undefined => {
	const from = place(view, line + start);
	if (from === undefined) return undefined;
	// A match that wraps onto the next row is as wide as its first letter's
	// width times its length.
	const to = place(view, line + end);
	const next = place(view, line + start + 1);
	const width =
		to !== undefined && to.top === from.top
			? to.left - from.left
			: ((next?.left ?? from.left) - from.left) * (end - start);
	return { left: from.left, top: from.top, width, height: from.height };
};

// What flash jump reads of editors, such as a diff's two sides: their lines
// on screen, and a jump puts the cursor at the match's start.
export const editorJumpText = (views: readonly EditorView[]): JumpText => {
	const lines = views.flatMap(shownLines);
	return {
		lines: lines.map((line) => line.text),
		rect(index, start, end) {
			const line = lines[index];
			return line && rectOf(line, start, end);
		},
		jump(index, start) {
			const line = lines[index];
			if (line === undefined) return;
			line.view.dispatch({ selection: { anchor: line.from + start } });
			line.view.focus();
		},
		cursor() {
			const view = views.find((one) => one.hasFocus) ?? views[0];
			if (view === undefined) return undefined;
			const shown = place(view, view.state.selection.main.head);
			return shown && { ...shown, width: 2 };
		},
	};
};
