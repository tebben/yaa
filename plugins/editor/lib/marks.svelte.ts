import { RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";

// Something pointed out in a text an editor shows: part of a line, counted
// from 0, or the whole line without `start`. Lines count from 1.
export type Mark = {
	line: number;
	start?: number;
	end?: number;
	className: string;
};

const set = StateEffect.define<readonly Mark[]>();

const build = (
	doc: EditorView["state"]["doc"],
	marks: readonly Mark[],
): DecorationSet => {
	const placed = marks
		.filter(({ line }) => line >= 1 && line <= doc.lines)
		.map((mark) => {
			const line = doc.line(mark.line);
			const from =
				mark.start === undefined
					? line.from
					: Math.min(line.from + mark.start, line.to);
			const to =
				mark.end === undefined ? from : Math.min(line.from + mark.end, line.to);
			return { ...mark, from, to };
		})
		// Whole lines before what is in them, as CodeMirror orders them.
		.sort(
			(a, b) =>
				a.from - b.from ||
				Number(a.start !== undefined) - Number(b.start !== undefined),
		);
	const builder = new RangeSetBuilder<Decoration>();
	for (const { start, from, to, className } of placed) {
		if (start === undefined) {
			builder.add(from, from, Decoration.line({ class: className }));
		} else if (to > from) {
			builder.add(from, to, Decoration.mark({ class: className }));
		}
	}
	return builder.finish();
};

// The marks an editor shows, which follow the text as it changes.
export const marks = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(shown, transaction) {
		for (const effect of transaction.effects) {
			if (effect.is(set)) return build(transaction.state.doc, effect.value);
		}
		return shown.map(transaction.changes);
	},
	provide: (field) => EditorView.decorations.from(field),
});

export const setMarks = (view: EditorView, shown: readonly Mark[]) =>
	view.dispatch({ effects: set.of(shown) });
