import { isolateHistory } from "@codemirror/commands";
import {
	type Range,
	StateEffect,
	StateField,
	type Text,
} from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	WidgetType,
} from "@codemirror/view";
import { parseConflicts } from "@yaa/contracts/conflicts";
import { type Take, takeLines } from "./merge-edit.ts";

// The conflicts in the text the merge view settles them in: each side's
// lines in its colour, and over each conflict the buttons that take a side.

// The branches the two sides are of, which the buttons name.
export type ConflictSides = { current: string; incoming: string };

// Replaces a conflict with what was taken, as one edit that can be undone.
export const takeConflict = (view: EditorView, index: number, which: Take) => {
	const { doc } = view.state;
	const lines = doc.toJSON();
	const block = parseConflicts(lines)[index];
	if (block === undefined) return;
	const taken = takeLines(lines, block, which);
	const last = block.end === doc.lines;
	view.dispatch({
		changes: {
			from: doc.line(block.start).from,
			to: last ? doc.line(block.end).to : doc.line(block.end + 1).from,
			insert: taken.join("\n") + (last || taken.length === 0 ? "" : "\n"),
		},
		annotations: isolateHistory.of("full"),
	});
};

class Buttons extends WidgetType {
	readonly index: number;
	readonly sides: ConflictSides;

	constructor(index: number, sides: ConflictSides) {
		super();
		this.index = index;
		this.sides = sides;
	}

	override eq(other: Buttons) {
		return (
			other.index === this.index &&
			other.sides.current === this.sides.current &&
			other.sides.incoming === this.sides.incoming
		);
	}

	override toDOM(view: EditorView) {
		const { current, incoming } = this.sides;
		const row = document.createElement("div");
		row.className = "yaa-conflict-actions yaa-actions";
		const choices: readonly (readonly [Take, string])[] = [
			["current", `Take ${current}`],
			["incoming", `Take ${incoming}`],
			["both", `Both, ${current} first`],
			["bothIncomingFirst", `Both, ${incoming} first`],
		];
		for (const [which, label] of choices) {
			const button = document.createElement("button");
			button.type = "button";
			button.className = "yaa-action";
			button.textContent = label;
			button.addEventListener("mousedown", (event) => event.preventDefault());
			button.addEventListener("click", () =>
				takeConflict(view, this.index, which),
			);
			row.append(button);
		}
		return row;
	}

	override ignoreEvent() {
		return true;
	}
}

const side = {
	current: Decoration.line({ class: "yaa-conflict-current" }),
	base: Decoration.line({ class: "yaa-conflict-base" }),
	incoming: Decoration.line({ class: "yaa-conflict-incoming" }),
};

const drawing = (doc: Text, sides: ConflictSides): DecorationSet => {
	const marks: Range<Decoration>[] = [];
	const whole = (from: number, to: number, mark: Decoration) => {
		for (let number = from; number <= to; number += 1) {
			marks.push(mark.range(doc.line(number).from));
		}
	};
	for (const [index, block] of parseConflicts(doc.toJSON()).entries()) {
		const { start, base, middle, end } = block;
		marks.push(
			Decoration.widget({
				widget: new Buttons(index, sides),
				block: true,
				side: -1,
			}).range(doc.line(start).from),
		);
		whole(start, (base ?? middle) - 1, side.current);
		if (base !== undefined) whole(base, middle - 1, side.base);
		whole(middle + 1, end, side.incoming);
	}
	return Decoration.set(marks, true);
};

// The sides of the conflicts to show; undefined while the editor is not the
// merge view's.
export const showConflicts = StateEffect.define<ConflictSides | undefined>();

type Drawn = { sides: ConflictSides | undefined; decorations: DecorationSet };

export const conflictMarks = StateField.define<Drawn>({
	create: () => ({ sides: undefined, decorations: Decoration.none }),
	update(drawn, transaction) {
		let { sides } = drawn;
		let changed = transaction.docChanged;
		for (const effect of transaction.effects) {
			if (!effect.is(showConflicts)) continue;
			sides = effect.value;
			changed = true;
		}
		if (!changed) return drawn;
		return {
			sides,
			decorations:
				sides === undefined
					? Decoration.none
					: drawing(transaction.state.doc, sides),
		};
	},
	provide: (self) =>
		EditorView.decorations.from(self, (drawn) => drawn.decorations),
});
