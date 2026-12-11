import { indentUnit } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import {
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	highlightTrailingWhitespace,
	highlightWhitespace,
	lineNumbers,
	scrollPastEnd,
} from "@codemirror/view";
import type { EditorSettings } from "./editor-options.ts";

// The editor's look, from the app's tokens: CodeMirror's styles are CSS, so
// a changed theme shows without telling the editor.
export const tokenTheme = EditorView.theme({
	"&": {
		flex: "1",
		minHeight: "0",
		backgroundColor: "var(--color-surface)",
		color: "var(--color-text)",
	},
	"&.cm-focused": { outline: "none" },
	".cm-content": { caretColor: "var(--color-accent)" },
	".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--color-accent)" },
	".cm-fat-cursor": {
		background: "var(--color-accent) !important",
		color: "var(--color-surface) !important",
	},
	"&:not(.cm-focused) .cm-fat-cursor": {
		background: "none !important",
		outline: "1px solid var(--color-accent) !important",
		color: "transparent !important",
	},
	"&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
		{ backgroundColor: "var(--color-selection)" },
	".cm-gutters": {
		backgroundColor: "var(--color-surface)",
		color: "var(--color-text-muted)",
		border: "none",
	},
	".cm-lineNumbers .cm-gutterElement": { padding: "0 var(--spacing-3)" },
	".cm-activeLine": { backgroundColor: "var(--color-raised)" },
	".cm-activeLineGutter": {
		backgroundColor: "transparent",
		color: "var(--color-text)",
	},
	".cm-selectionMatch": { backgroundColor: "var(--color-pressed)" },
	".cm-searchMatch": {
		backgroundColor: "var(--color-pressed)",
		outline: "1px solid var(--color-border-strong)",
	},
	".cm-searchMatch.cm-searchMatch-selected": {
		backgroundColor: "var(--color-selection)",
	},
	".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
		backgroundColor: "var(--color-pressed)",
		outline: "1px solid var(--color-border-strong)",
	},
	".cm-panels": {
		backgroundColor: "var(--color-panel-header)",
		color: "var(--color-text-muted)",
	},
	".cm-panels.cm-panels-bottom": {
		borderTop:
			"1px solid color-mix(in srgb, var(--color-border) 75%, transparent)",
	},
	".cm-panel input, .cm-panel button": {
		font: "inherit",
		color: "var(--color-text)",
	},
	".cm-vim-panel": {
		padding: "var(--spacing-1) var(--spacing-3)",
		fontFamily: "var(--font-mono)",
		fontSize: "var(--text-xs)",
	},
	".cm-vim-panel input": {
		border: "none",
		outline: "none",
		background: "transparent",
	},
	".cm-highlightSpace": {
		backgroundImage:
			"radial-gradient(circle at 50% 55%, var(--color-border-strong) 20%, transparent 5%)",
	},
	// The merge view's changed lines and text.
	"&.cm-merge-a .cm-changedLine, .cm-deletedChunk": {
		backgroundColor:
			"color-mix(in srgb, var(--color-diff-removed) 55%, transparent)",
	},
	"&.cm-merge-b .cm-changedLine": {
		backgroundColor:
			"color-mix(in srgb, var(--color-diff-added) 55%, transparent)",
	},
	"&.cm-merge-a .cm-changedText, .cm-deletedChunk .cm-deletedText": {
		background: "var(--color-diff-removed)",
	},
	"&.cm-merge-b .cm-changedText": { background: "var(--color-diff-added)" },
	".cm-collapsedLines": {
		background: "var(--color-raised)",
		color: "var(--color-text-muted)",
	},
});

// Monaco takes a line height under 8 as a multiple of the font size, and 0
// as its own choice.
const lineHeight = (height: number) => {
	if (height <= 0) return "1.5";
	return height < 8 ? String(height) : `${height}px`;
};

// A line's number, or its distance from the cursor's line, which keeps its
// own.
const relative = (number: number, state: EditorState) => {
	const at = state.doc.lineAt(state.selection.main.head).number;
	return String(number === at ? number : Math.abs(number - at));
};

// The line numbers the settings ask for. Relative ones count from the
// cursor's line, so the editor asks again when that line changes.
export const numbersExtension = (settings: EditorSettings): Extension => {
	const numbers = settings["editor.lineNumbers"];
	if (numbers === "off") return [];
	return lineNumbers(
		numbers === "relative" ? { formatNumber: relative } : undefined,
	);
};

// What the editor's other settings ask of CodeMirror. The settings it has no
// match for yet are listed in docs/decisions/0120-codemirror-prototype.md.
export const settingsExtension = (
	settings: EditorSettings,
	fontFamily: string,
): Extension => {
	const whitespace = settings["editor.renderWhitespace"];
	const tab = settings["editor.tabSize"];
	return [
		EditorView.theme({
			".cm-scroller": {
				fontFamily,
				fontSize: `${settings["editor.fontSize"]}px`,
				lineHeight: lineHeight(settings["editor.lineHeight"]),
				fontVariantLigatures: settings["editor.fontLigatures"]
					? "normal"
					: "none",
			},
		}),
		settings["editor.wordWrap"] === "off" ? [] : EditorView.lineWrapping,
		settings["editor.renderLineHighlight"] === "none"
			? []
			: [highlightActiveLine(), highlightActiveLineGutter()],
		settings["editor.scrollBeyondLastLine"] ? scrollPastEnd() : [],
		whitespace === "all" ? highlightWhitespace() : [],
		whitespace === "trailing" ? highlightTrailingWhitespace() : [],
		EditorState.tabSize.of(tab),
		indentUnit.of(settings["editor.insertSpaces"] ? " ".repeat(tab) : "\t"),
	];
};
