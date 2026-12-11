import { Annotation } from "@codemirror/state";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import { type editor, Range } from "monaco-editor/editor";
import { textEdits } from "./text-edits.ts";

// The prototype keeps a file's text where the editor panel has it, in a
// Monaco model, which saving, drafts and disk changes go by
// (docs/decisions/0120-codemirror-prototype.md). A CodeMirror editor shows
// the model's text and the two follow each other.

const fromModel = Annotation.define<boolean>();

// The model's text as CodeMirror holds text, with `\n` between lines.
export const modelText = (model: editor.ITextModel) =>
	model.getLinesContent().join("\n");

export type ModelBinding = {
	// Takes what was typed in the editor to the model.
	push(update: ViewUpdate): void;
	dispose(): void;
};

export const bindModel = (
	view: EditorView,
	model: editor.ITextModel,
): ModelBinding => {
	let pushing = false;
	// A change from elsewhere, such as the file read again from disk.
	const listening = model.onDidChangeContent(() => {
		if (pushing) return;
		const edits = textEdits(view.state.doc.toString(), modelText(model));
		if (edits.length === 0) return;
		view.dispatch({
			changes: edits.map(({ start, end, text }) => ({
				from: start,
				to: end,
				insert: text,
			})),
			annotations: fromModel.of(true),
		});
	});
	return {
		push(update) {
			if (
				!update.docChanged ||
				update.transactions.some((transaction) =>
					transaction.annotation(fromModel),
				)
			) {
				return;
			}
			const before = update.startState.doc;
			const edits: { range: Range; text: string }[] = [];
			update.changes.iterChanges((from, to, _fromAfter, _toAfter, inserted) => {
				const start = before.lineAt(from);
				const end = before.lineAt(to);
				edits.push({
					range: new Range(
						start.number,
						from - start.from + 1,
						end.number,
						to - end.from + 1,
					),
					text: inserted.toString(),
				});
			});
			pushing = true;
			try {
				model.pushEditOperations([], edits, () => null);
			} finally {
				pushing = false;
			}
		},
		dispose: () => listening.dispose(),
	};
};
