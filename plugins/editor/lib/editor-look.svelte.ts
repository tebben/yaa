import { bracketMatching, foldGutter, indentUnit } from "@codemirror/language";
import { highlightSelectionMatches } from "@codemirror/search";
import {
	EditorState,
	type Extension,
	RangeSetBuilder,
} from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	drawSelection,
	EditorView,
	GutterMarker,
	gutter,
	highlightActiveLine,
	highlightActiveLineGutter,
	highlightWhitespace,
	lineNumbers,
	scrollPastEnd,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import { codeFont } from "./code-font.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import { type Indent, indentColumns } from "./indentation.ts";
import { scrollMarks } from "./scroll-marks.svelte.ts";

// A line height under 8 is a multiple of the font size, and 0 the editor's
// own choice.
const lineHeight = (height: number) => {
	if (height <= 0) return "1.5";
	return height < 8 ? String(height) : `${height}px`;
};

class NumberMarker extends GutterMarker {
	readonly text: string;

	constructor(text: string) {
		super();
		this.text = text;
	}

	override eq(other: NumberMarker) {
		return other.text === this.text;
	}

	override toDOM() {
		return document.createTextNode(this.text);
	}
}

const cursorLine = (state: EditorState) =>
	state.doc.lineAt(state.selection.main.head).number;

// Each line's distance from the cursor's line, which keeps its own number.
// Drawn again only when the cursor changes line.
const relativeNumbers = gutter({
	class: "cm-lineNumbers",
	lineMarker(view, line) {
		const number = view.state.doc.lineAt(line.from).number;
		const at = cursorLine(view.state);
		return new NumberMarker(
			String(number === at ? number : Math.abs(number - at)),
		);
	},
	lineMarkerChange: (update) =>
		cursorLine(update.startState) !== cursorLine(update.state),
	initialSpacer: (view) => new NumberMarker(String(view.state.doc.lines)),
	updateSpacer: (_spacer, update) =>
		new NumberMarker(String(update.state.doc.lines)),
});

const guide = (count: number) =>
	Decoration.line({
		class: "yaa-guides",
		attributes: { style: `--yaa-guides: ${count}` },
	});

// A thin line at each step of a line's indentation. A blank line takes the
// lines around it, so a block's guides run through it.
const indentGuides = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = this.build(view);
		}

		update(update: ViewUpdate) {
			if (update.docChanged || update.viewportChanged) {
				this.decorations = this.build(update.view);
			}
		}

		build(view: EditorView) {
			const { doc, tabSize } = view.state;
			const unit = view.state.facet(indentUnit);
			const step = unit === "\t" ? tabSize : unit.length;
			const depth = (number: number) => {
				const { text } = doc.line(number);
				return text.trim() === ""
					? undefined
					: Math.floor(indentColumns(text, tabSize) / step);
			};
			// The depth of the nearest line with text, looking one way.
			const near = (from: number, way: 1 | -1) => {
				for (
					let number = from;
					number >= 1 && number <= doc.lines && Math.abs(number - from) < 100;
					number += way
				) {
					const found = depth(number);
					if (found !== undefined) return found;
				}
				return 0;
			};
			const builder = new RangeSetBuilder<Decoration>();
			for (const { from, to } of view.visibleRanges) {
				for (let pos = from; pos <= to; ) {
					const line = doc.lineAt(pos);
					const count =
						depth(line.number) ??
						Math.max(near(line.number, -1), near(line.number, 1));
					if (count > 0) builder.add(line.from, line.from, guide(count));
					pos = line.to + 1;
				}
			}
			return builder.finish();
		}
	},
	{ decorations: (plugin) => plugin.decorations },
);

// The widest indentation a wrapped line keeps, so deep code still has room.
const MAX_HANG = 40;

const hang = (columns: number) =>
	Decoration.line({
		class: "yaa-hang",
		attributes: { style: `--yaa-hang: ${columns}` },
	});

// The rest of a wrapped line starts under its first letter, not at the edge.
const wrapIndent = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = this.build(view);
		}

		update(update: ViewUpdate) {
			if (
				update.docChanged ||
				update.viewportChanged ||
				update.startState.tabSize !== update.state.tabSize
			) {
				this.decorations = this.build(update.view);
			}
		}

		build(view: EditorView) {
			const { doc, tabSize } = view.state;
			const builder = new RangeSetBuilder<Decoration>();
			for (const { from, to } of view.visibleRanges) {
				for (let pos = from; pos <= to; ) {
					const line = doc.lineAt(pos);
					const columns = Math.min(indentColumns(line.text, tabSize), MAX_HANG);
					if (columns > 0) builder.add(line.from, line.from, hang(columns));
					pos = line.to + 1;
				}
			}
			return builder.finish();
		}
	},
	{ decorations: (plugin) => plugin.decorations },
);

const space = Decoration.mark({ class: "cm-highlightSpace" });
const tab = Decoration.mark({ class: "cm-highlightTab" });

// Whitespace shown where `shows` says, for the lines on screen.
const whitespaceWhere = (
	shows: (state: EditorState, pos: number, text: string, at: number) => boolean,
) =>
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
				this.decorations = this.build(view);
			}

			update(update: ViewUpdate) {
				if (
					update.docChanged ||
					update.viewportChanged ||
					update.selectionSet
				) {
					this.decorations = this.build(update.view);
				}
			}

			build(view: EditorView) {
				const builder = new RangeSetBuilder<Decoration>();
				for (const { from, to } of view.visibleRanges) {
					for (let pos = from; pos <= to; ) {
						const line = view.state.doc.lineAt(pos);
						for (let at = 0; at < line.length; at += 1) {
							const char = line.text[at];
							if (char !== " " && char !== "\t") continue;
							if (!shows(view.state, line.from + at, line.text, at)) continue;
							builder.add(
								line.from + at,
								line.from + at + 1,
								char === " " ? space : tab,
							);
						}
						pos = line.to + 1;
					}
				}
				return builder.finish();
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);

// Every space and tab but a single space between two words.
const boundaryWhitespace = whitespaceWhere((_state, _pos, text, at) => {
	const before = text[at - 1];
	const after = text[at + 1];
	return (
		text[at] === "\t" ||
		before === undefined ||
		after === undefined ||
		before === " " ||
		before === "\t" ||
		after === " " ||
		after === "\t"
	);
});

// The spaces and tabs a line ends with.
const trailingWhitespace = whitespaceWhere(
	(_state, _pos, text, at) => text.slice(at).trim() === "",
);

const selectedWhitespace = whitespaceWhere((state, pos) =>
	state.selection.ranges.some(({ from, to }) => pos >= from && pos < to),
);

const whitespace = (shown: EditorSettings["editor.renderWhitespace"]) => {
	switch (shown) {
		case "all":
			return highlightWhitespace();
		case "trailing":
			return trailingWhitespace;
		case "boundary":
			return boundaryWhitespace;
		case "selection":
			return selectedWhitespace;
		case "none":
			return [];
	}
};

// The line numbers the settings ask for.
const numbers = (shown: EditorSettings["editor.lineNumbers"]) => {
	if (shown === "off") return [];
	return shown === "relative" ? relativeNumbers : lineNumbers();
};

const lineHighlight = (
	shown: EditorSettings["editor.renderLineHighlight"],
): Extension => {
	switch (shown) {
		case "none":
			return [];
		case "gutter":
			return highlightActiveLineGutter();
		case "line":
			return highlightActiveLine();
		case "all":
			return [highlightActiveLine(), highlightActiveLineGutter()];
	}
};

const foldArrows = foldGutter({
	markerDOM(open) {
		const mark = document.createElement("span");
		mark.textContent = open ? "⌄" : "›";
		if (!open) mark.className = "yaa-folded";
		return mark;
	},
});

// What the settings ask of a CodeMirror editor, but its indentation, which
// each text has for itself (`indentation`).
export const settingsLook = (settings: EditorSettings): Extension => {
	const wrap = settings["editor.wordWrap"];
	const blinking = settings["editor.cursorBlinking"];
	const spacing = settings["editor.letterSpacing"];
	const ruler = settings["editor.ruler"];
	const folds = settings["editor.foldArrows"];
	return [
		EditorView.theme({
			// The lines sticky scroll keeps are outside what scrolls.
			".cm-scroller, .yaa-sticky": {
				fontFamily: codeFont(settings),
				fontSize: `${settings["editor.fontSize"]}px`,
				lineHeight: lineHeight(settings["editor.lineHeight"]),
				fontVariantLigatures: settings["editor.fontLigatures"]
					? "normal"
					: "none",
				fontWeight: settings["editor.fontWeight"],
				letterSpacing: `${spacing}px`,
				scrollBehavior: settings["editor.smoothScrolling"] ? "smooth" : "auto",
			},
			"&.yaa-cursor-line .cm-cursor": {
				borderLeftWidth: `${settings["editor.cursorWidth"]}px`,
			},
			".cm-content": {
				// Wrapping at a column: the text is no wider than that many letters.
				...(wrap === "wordWrapColumn"
					? { maxWidth: `${settings["editor.wordWrapColumn"] + 1}ch` }
					: {}),
				// The ruler: a line after that many letters, past the lines' own
				// padding.
				...(ruler > 0
					? {
							backgroundImage:
								"linear-gradient(var(--color-border), var(--color-border))",
							backgroundRepeat: "no-repeat",
							backgroundSize: "1px 100%",
							backgroundPosition: `calc(var(--spacing-1) + ${ruler} * (1ch + ${spacing}px)) 0`,
						}
					: {}),
			},
		}),
		EditorView.editorAttributes.of({
			class: [
				`yaa-cursor-${settings["editor.cursorStyle"]}`,
				`yaa-blink-${blinking}`,
				settings["editor.smoothCaret"] ? "yaa-smooth-caret" : "",
				settings["editor.bracketPairColorization"] ? "yaa-bracket-colors" : "",
				folds === "always" ? "yaa-fold-arrows" : "",
			].join(" "),
		}),
		drawSelection({ cursorBlinkRate: blinking === "solid" ? 0 : 1200 }),
		wrap === "off" ? [] : [EditorView.lineWrapping, wrapIndent],
		numbers(settings["editor.lineNumbers"]),
		lineHighlight(settings["editor.renderLineHighlight"]),
		settings["editor.scrollBeyondLastLine"] ? scrollPastEnd() : [],
		settings["editor.indentGuides"] ? indentGuides : [],
		whitespace(settings["editor.renderWhitespace"]),
		settings["editor.matchBrackets"] ? bracketMatching() : [],
		settings["editor.selectionMatches"] ? highlightSelectionMatches() : [],
		settings["editor.scrollMarks"] ? scrollMarks : [],
		// After the line numbers.
		folds === "off" ? [] : foldArrows,
	];
};

// How a text is indented.
export const indentation = ({ insertSpaces, tabSize }: Indent): Extension => [
	EditorState.tabSize.of(tabSize),
	indentUnit.of(insertSpaces ? " ".repeat(tabSize) : "\t"),
	EditorView.theme({ ".cm-content": { "--yaa-indent": `${tabSize}ch` } }),
];

// The settings' indentation, which a text keeps unless its own lines say
// otherwise and the settings have them read.
export const settingsIndent = (settings: EditorSettings): Indent => ({
	insertSpaces: settings["editor.insertSpaces"],
	tabSize: settings["editor.tabSize"],
});
