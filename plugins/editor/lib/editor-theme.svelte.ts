import { EditorView } from "@codemirror/view";

// How CodeMirror's own parts look, from the app's tokens. What the editor
// adds to it is styled in code-editor.css.

const soft = (token: string, part: number) =>
	`color-mix(in srgb, var(--color-${token}) ${part}%, transparent)`;

const focusedSelection =
	"&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground";

const cursorLayer = "> .cm-scroller > .cm-cursorLayer";

export const editorTheme = EditorView.theme({
	"&": {
		height: "100%",
		// What the editor stacks, such as its status line, stays under what
		// the app puts over it.
		isolation: "isolate",
		background: "var(--color-surface)",
		color: "var(--color-text)",
	},
	"&.cm-focused": { outline: "none" },
	".cm-scroller": { overflow: "auto" },
	".cm-content": {
		padding: "var(--spacing-1) 0",
		caretColor: "var(--color-accent)",
	},
	".cm-line": { padding: "0 var(--spacing-3) 0 var(--spacing-1)" },
	// A wrapped line keeps its indentation (`wrapIndent`).
	".cm-line.yaa-hang": {
		paddingLeft: "calc(var(--spacing-1) + var(--yaa-hang) * 1ch)",
		textIndent: "calc(var(--yaa-hang) * -1ch)",
	},
	".cm-gutters": {
		border: "none",
		background: "var(--color-surface)",
		color: "var(--color-text-muted)",
	},
	".cm-lineNumbers .cm-gutterElement": {
		minWidth: "4ch",
		padding: "0 var(--spacing-1) 0 var(--spacing-1_5)",
	},
	".cm-activeLineGutter": {
		background: "transparent",
		color: "var(--color-text)",
	},
	// Over the selection, which is drawn under the text.
	".cm-activeLine": { backgroundColor: soft("hover", 55) },
	".cm-selectionBackground": { background: "var(--color-pressed)" },
	[focusedSelection]: { background: "var(--color-selection)" },
	".cm-cursor, .cm-dropCursor": {
		borderLeft: "2px solid var(--color-accent)",
	},
	".cm-cursor-secondary": { borderLeftColor: "var(--color-text-soft)" },
	// The cursor's shape and how it blinks, as the settings ask.
	"&.yaa-cursor-block .cm-cursor": {
		width: "1ch",
		borderLeft: "none",
		background: soft("accent", 55),
	},
	"&.yaa-cursor-underline .cm-cursor": {
		width: "1ch",
		borderLeft: "none",
		borderBottom: "2px solid var(--color-accent)",
	},
	[`&.cm-focused.yaa-blink-smooth ${cursorLayer}`]: {
		animationTimingFunction: "ease-in-out",
	},
	[`&.cm-focused.yaa-blink-phase ${cursorLayer}`]: {
		animationTimingFunction: "linear",
	},
	[`&.cm-focused.yaa-blink-expand ${cursorLayer}`]: { animation: "none" },
	"&.cm-focused.yaa-blink-expand .cm-cursor": {
		animation: "yaa-cursor-expand 1.2s ease-in-out infinite",
	},
	"@keyframes yaa-cursor-expand": { "50%": { transform: "scaleY(0)" } },
	"&.yaa-smooth-caret .cm-cursor": {
		transition: "left 80ms ease-out, top 80ms ease-out",
	},
	".cm-selectionMatch": {
		borderRadius: "2px",
		background: "var(--color-accent-soft)",
		boxShadow: "0 0 0 1px var(--color-border-strong)",
	},
	".cm-searchMatch": {
		borderRadius: "2px",
		background: soft("state-attention", 28),
	},
	".cm-searchMatch.cm-searchMatch-selected": {
		background: soft("state-attention", 55),
	},
	"&.cm-focused .cm-matchingBracket": {
		borderRadius: "2px",
		background: "var(--color-pressed)",
		boxShadow: "0 0 0 1px var(--color-focus)",
	},
	"&.cm-focused .cm-nonmatchingBracket": {
		background: soft("state-error", 30),
	},
	".cm-foldGutter .cm-gutterElement": {
		padding: "0 var(--spacing-0_5)",
		color: "transparent",
		cursor: "pointer",
		transition: "color 120ms",
	},
	// The arrows show while the pointer is on the gutters, and where a fold is
	// closed.
	".cm-gutters:hover .cm-foldGutter .cm-gutterElement, &.yaa-fold-arrows .cm-foldGutter .cm-gutterElement, .cm-foldGutter .cm-gutterElement:has(.yaa-folded)":
		{ color: "var(--color-text-muted)" },
	".cm-foldGutter .cm-gutterElement:hover": { color: "var(--color-text)" },
	".cm-foldPlaceholder": {
		margin: "0 var(--spacing-1)",
		padding: "0 var(--spacing-1_5)",
		border: "1px solid var(--color-border-strong)",
		borderRadius: "var(--radius-chip)",
		background: "var(--color-raised)",
		color: "var(--color-text-muted)",
	},
	".cm-highlightSpace": {
		backgroundImage: `radial-gradient(circle at 50% 55%, ${soft("text-muted", 50)} 1px, transparent 1.5px)`,
	},
	".cm-highlightTab": {
		backgroundImage: `linear-gradient(90deg, transparent 15%, ${soft("text-muted", 55)} 15%, ${soft("text-muted", 55)} 85%, transparent 85%)`,
		backgroundSize: "100% 1px",
		backgroundPosition: "center",
		backgroundRepeat: "no-repeat",
	},
	".cm-panels": {
		background: "var(--color-panel-header)",
		color: "var(--color-text-soft)",
		fontFamily: "var(--font-sans)",
		fontSize: "var(--text-xs)",
	},
	".cm-panels.cm-panels-top": {
		borderBottom: "1px solid var(--color-border-strong)",
	},
	".cm-panels.cm-panels-bottom": {
		borderTop: "1px solid var(--color-border)",
	},
	".cm-panel.cm-search": {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		gap: "var(--spacing-1)",
		padding:
			"var(--spacing-1_5) var(--spacing-control) var(--spacing-1_5) var(--spacing-3)",
	},
	".cm-panel.cm-search br": { flexBasis: "100%", height: "0", content: '""' },
	".cm-panel.cm-search label": {
		display: "inline-flex",
		alignItems: "center",
		gap: "var(--spacing-1)",
		margin: "0 var(--spacing-1)",
		color: "var(--color-text-muted)",
		fontSize: "var(--text-2xs)",
	},
	".cm-panel.cm-search input[type=checkbox]": {
		margin: "0",
		accentColor: "var(--color-accent)",
	},
	".cm-textfield": {
		width: "var(--spacing-field)",
		maxWidth: "100%",
		margin: "0",
		padding: "var(--spacing-0_5) var(--spacing-2)",
		border: "1px solid var(--color-border-strong)",
		borderRadius: "var(--radius-control)",
		background: "var(--color-surface)",
		color: "var(--color-text)",
		fontFamily: "var(--font-mono)",
		fontSize: "var(--text-xs)",
		lineHeight: "var(--leading-tight)",
	},
	".cm-textfield:focus": {
		borderColor: "var(--color-focus)",
		outline: "none",
	},
	".cm-button": {
		margin: "0",
		padding: "var(--spacing-0_5) var(--spacing-2)",
		border: "1px solid var(--color-border)",
		borderRadius: "var(--radius-control)",
		background: "var(--color-raised)",
		backgroundImage: "none",
		color: "var(--color-text-soft)",
		fontSize: "var(--text-xs)",
		lineHeight: "var(--leading-tight)",
		cursor: "pointer",
	},
	".cm-button:hover": {
		background: "var(--color-hover)",
		color: "var(--color-text)",
	},
	".cm-button:active": {
		background: "var(--color-pressed)",
		backgroundImage: "none",
	},
	".cm-panel.cm-search [name=close]": {
		top: "var(--spacing-1)",
		right: "var(--spacing-2)",
		width: "var(--spacing-row)",
		height: "var(--spacing-row)",
		borderRadius: "var(--radius-chip)",
		color: "var(--color-text-muted)",
		fontSize: "var(--text-lg)",
		lineHeight: "1",
		cursor: "pointer",
	},
	".cm-panel.cm-search [name=close]:hover": {
		background: "var(--color-hover)",
		color: "var(--color-text)",
	},
	// Vim's status line: the mode, and what is typed after / and :.
	".cm-vim-panel": {
		minHeight: "var(--leading-tight)",
		padding: "var(--spacing-1) var(--spacing-3)",
		color: "var(--color-text-muted)",
		fontFamily: "var(--font-mono)",
		fontSize: "var(--text-xs)",
		lineHeight: "var(--leading-tight)",
	},
	".cm-vim-panel input": {
		border: "none",
		outline: "none",
		background: "transparent",
		color: "var(--color-text)",
		font: "inherit",
	},
	".cm-fat-cursor": {
		background: "var(--color-accent)",
		color: "var(--color-chrome) !important",
	},
	"&:not(.cm-focused) .cm-fat-cursor": {
		background: "none",
		outline: "1px solid var(--color-accent)",
		color: "transparent !important",
	},
	".cm-tooltip": {
		border: "1px solid var(--color-border-strong)",
		borderRadius: "var(--radius-control)",
		background: "var(--color-overlay)",
		color: "var(--color-text)",
	},
	// A diff: the changed lines of each side, and what changed in them.
	"&.cm-merge-a .cm-changedLine, .cm-deletedChunk": {
		backgroundColor: "var(--color-diff-removed)",
	},
	"&.cm-merge-b .cm-changedLine, .cm-insertedLine": {
		backgroundColor: "var(--color-diff-added)",
	},
	"&.cm-merge-a .cm-changedText, .cm-deletedChunk .cm-deletedText": {
		background: soft("state-error", 28),
	},
	"&.cm-merge-b .cm-changedText, .cm-insertedLine .cm-changedText": {
		background: soft("state-done", 30),
	},
	".cm-deletedChunk": { paddingLeft: "var(--spacing-1)" },
	".cm-deletedChunk .cm-chunkButtons": { display: "none" },
	"&.cm-merge-a .cm-changedLineGutter, .cm-deletedLineGutter": {
		background: "var(--color-state-error)",
	},
	"&.cm-merge-b .cm-changedLineGutter, .cm-changedLineGutter": {
		background: "var(--color-state-done)",
	},
	".cm-changeGutter": { width: "3px", paddingLeft: "0" },
	".cm-collapsedLines": {
		padding: "var(--spacing-0_5) var(--spacing-3)",
		background: "var(--color-panel-header)",
		backgroundImage: "none",
		color: "var(--color-text-muted)",
		fontFamily: "var(--font-sans)",
		fontSize: "var(--text-xs)",
	},
	".cm-collapsedLines:hover": { color: "var(--color-text)" },
});
