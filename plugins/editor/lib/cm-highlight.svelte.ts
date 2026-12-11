import {
	type Extension,
	RangeSetBuilder,
	StateEffect,
} from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import {
	type LineState,
	type LineTokenizer,
	lineTokenizer,
} from "@yaa/syntax/line-tokenizer";
import { kindColors, kinds, type TokenKind } from "@yaa/syntax/token-kind";

// CodeMirror highlighting from the app's TextMate grammars (@yaa/syntax), as
// Monaco's is (docs/decisions/0120-codemirror-prototype.md). A grammar reads a
// line from where the line before ended, so the end of every line read so far
// is kept, and an edit drops those from its first line on.

// Plain text takes the editor's own colour.
const marks = new Map<TokenKind, Decoration>(
	kinds
		.filter((kind) => kind !== "text")
		.map((kind) => [kind, Decoration.mark({ class: `yaa-tok-${kind}` })]),
);

// Each kind's colour, from the app's tokens.
export const highlightTheme = EditorView.baseTheme(
	Object.fromEntries(
		kinds.map((kind) => [
			`.yaa-tok-${kind}`,
			{ color: `var(--color-${kindColors[kind]})` },
		]),
	),
);

// More lines were read, or the grammar arrived: draw again.
const read = StateEffect.define<null>();

// How long lines above the ones on screen are read before the window gets
// its turn; the rest follows.
const BUDGET_MS = 15;

export const highlighting = (grammar: string): Extension =>
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet = Decoration.none;
			private tokenizer: LineTokenizer | undefined;
			// Where the grammar stood at the end of line 1, 2 and so on.
			private ends: LineState[] = [];
			private gone = false;
			private waiting = false;
			private readonly view: EditorView;

			constructor(view: EditorView) {
				this.view = view;
				void lineTokenizer(grammar).then((tokenizer) => {
					this.tokenizer = tokenizer;
					this.again();
				});
			}

			private again() {
				if (this.gone || this.waiting) return;
				this.waiting = true;
				setTimeout(() => {
					this.waiting = false;
					if (!this.gone) this.view.dispatch({ effects: read.of(null) });
				});
			}

			update(update: ViewUpdate) {
				if (update.docChanged) {
					let first = Number.POSITIVE_INFINITY;
					update.changes.iterChangedRanges((from) => {
						first = Math.min(first, update.startState.doc.lineAt(from).number);
					});
					this.ends.length = Math.min(this.ends.length, first - 1);
				}
				if (
					update.docChanged ||
					update.viewportChanged ||
					update.transactions.some((transaction) =>
						transaction.effects.some((effect) => effect.is(read)),
					)
				) {
					this.decorations = this.build();
				}
			}

			private build(): DecorationSet {
				const { tokenizer, view } = this;
				if (tokenizer === undefined) return Decoration.none;
				const { doc } = view.state;
				const from = doc.lineAt(view.viewport.from).number;
				const to = doc.lineAt(view.viewport.to).number;
				const builder = new RangeSetBuilder<Decoration>();
				const began = performance.now();
				for (
					let number = Math.min(this.ends.length, from - 1) + 1;
					number <= to;
					number += 1
				) {
					// Still above the screen and out of time: what shows stays
					// plain until the lines above it are read.
					if (number < from && performance.now() - began > BUDGET_MS) {
						this.again();
						break;
					}
					const line = doc.line(number);
					const { tokens, end } = tokenizer.tokenize(
						line.text,
						this.ends[number - 2] ?? tokenizer.start,
					);
					this.ends[number - 1] = end;
					if (number < from) continue;
					tokens.forEach(({ startIndex, kind }, index) => {
						const mark = marks.get(kind);
						const until = tokens[index + 1]?.startIndex ?? line.length;
						if (mark !== undefined && until > startIndex) {
							builder.add(line.from + startIndex, line.from + until, mark);
						}
					});
				}
				return builder.finish();
			}

			destroy() {
				this.gone = true;
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
