import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import {
	defaultKeymap,
	history,
	historyKeymap,
	indentWithTab,
} from "@codemirror/commands";
import {
	bracketMatching,
	codeFolding,
	foldGutter,
	foldKeymap,
	foldService,
	indentOnInput,
	indentService,
} from "@codemirror/language";
import {
	highlightSelectionMatches,
	search,
	searchKeymap,
} from "@codemirror/search";
import {
	Annotation,
	Compartment,
	EditorState,
	type Extension,
	Prec,
	type StateEffect,
} from "@codemirror/state";
import {
	crosshairCursor,
	dropCursor,
	EditorView,
	keymap,
	rectangularSelection,
} from "@codemirror/view";
import type { OpenDocument } from "@yaa/plugin-api/ui";
import "./code-editor.css";
import { selectedLines } from "./annotation-places.ts";
import {
	indentation,
	settingsIndent,
	settingsLook,
} from "./editor-look.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import { editorTheme } from "./editor-theme.svelte.ts";
import { highlighting } from "./highlight.svelte.ts";
import { detectIndent, foldEnd, indentColumns } from "./indentation.ts";
import { closing } from "./languages.ts";
import { stickyScroll } from "./sticky-scroll.svelte.ts";
import type { TextDoc } from "./text-doc.svelte.ts";
import { textEdits } from "./text-edits.ts";
import {
	hostVim,
	setVimEscape,
	type VimHost,
	vimIdle,
	vimKeys,
} from "./vim.svelte.ts";

// The CodeMirror 6 editors every view of the editor is made of
// (docs/decisions/0030-editor-codemirror.md): the state a text is shown
// with, and keeping an editor and the text it shows the same.

export type At = NonNullable<OpenDocument["at"]>;

// What the settings decide, changed in every state that has them.
const look = new Compartment();
const indent = new Compartment();
const vimMode = new Compartment();
const sticky = new Compartment();

// A change that came from the text, not from typing in this editor.
const fromDoc = Annotation.define<boolean>();

// The text each editor shows and tells of what is typed in it.
const shown = new WeakMap<EditorView, TextDoc>();

const tellDoc = EditorView.updateListener.of((update) => {
	const doc = shown.get(update.view);
	if (doc === undefined) return;
	for (const transaction of update.transactions) {
		if (transaction.docChanged && transaction.annotation(fromDoc) !== true) {
			doc.change(transaction.changes, update.view);
		}
	}
});

// The text an editor shows, if it follows one.
export const docOf = (view: EditorView): TextDoc | undefined => shown.get(view);

// A new line starts as deep as the one before it, one step deeper after an
// opening bracket.
const keepIndent = indentService.of((context, pos) => {
	const line = context.lineAt(pos, -1);
	const before = line.text.slice(0, pos - line.from);
	const columns = indentColumns(before, context.state.tabSize);
	return /[([{]\s*$/.test(before) ? columns + context.unit : columns;
});

// A line folds the deeper lines that follow it.
const foldByIndent = foldService.of((state, from) => {
	const { doc, tabSize } = state;
	const start = doc.lineAt(from);
	const last = foldEnd(
		(index) => (index < doc.lines ? doc.line(index + 1).text : undefined),
		start.number - 1,
		tabSize,
	);
	return last === undefined
		? null
		: { from: start.to, to: doc.line(last + 1).to };
});

// Shift F10 opens the panel's context menu at the cursor, as the Menu key
// does.
const menuKey = keymap.of([
	{
		key: "Shift-F10",
		run(view) {
			const at = view.coordsAtPos(view.state.selection.main.head);
			if (at === null) return false;
			view.contentDOM.dispatchEvent(
				new MouseEvent("contextmenu", {
					bubbles: true,
					cancelable: true,
					clientX: at.left,
					clientY: at.bottom,
				}),
			);
			return true;
		},
	},
]);

const indentOf = (settings: EditorSettings, lines: readonly string[]) => {
	const set = settingsIndent(settings);
	return indentation(
		settings["editor.detectIndentation"] ? detectIndent(lines, set) : set,
	);
};

const vimOf = (settings: EditorSettings) =>
	settings["keyboard.vim"] ? vimKeys() : [];

const stickyOf = (settings: EditorSettings) =>
	settings["editor.stickyScroll"] ? stickyScroll : [];

export type StateOptions = {
	readOnly?: boolean;
	// What this editor has beside what every editor has.
	extra?: Extension;
};

// What an editor that shows a text, or nothing, is made of.
export const codeExtensions = (
	doc: TextDoc | undefined,
	settings: EditorSettings,
	{ readOnly = false, extra = [] }: StateOptions = {},
): Extension => {
	const language = doc?.language;
	return [
		// Over the looks other extensions come with, such as vim's cursor.
		Prec.highest(editorTheme),
		// Before the other keys, which vim's take precedence over.
		vimMode.of(vimOf(settings)),
		extra,
		history(),
		dropCursor(),
		EditorState.allowMultipleSelections.of(true),
		rectangularSelection(),
		crosshairCursor(),
		indentOnInput(),
		keepIndent,
		bracketMatching(),
		closeBrackets(),
		// The line numbers come before the fold arrows.
		look.of(settingsLook(settings)),
		codeFolding(),
		foldGutter({
			markerDOM(open) {
				const mark = document.createElement("span");
				mark.textContent = open ? "⌄" : "›";
				if (!open) mark.className = "yaa-folded";
				return mark;
			},
		}),
		foldByIndent,
		highlightSelectionMatches(),
		search({ top: true }),
		menuKey,
		keymap.of([
			...closeBracketsKeymap,
			...defaultKeymap,
			...historyKeymap,
			...searchKeymap,
			...foldKeymap,
			indentWithTab,
		]),
		EditorState.readOnly.of(readOnly || doc === undefined),
		EditorState.languageData.of(() => [
			{
				commentTokens: {
					...(language?.line === undefined ? {} : { line: language.line }),
					...(language?.block === undefined
						? {}
						: { block: { open: language.block[0], close: language.block[1] } }),
				},
				closeBrackets: { brackets: [...closing(language)] },
			},
		]),
		indent.of(indentOf(settings, doc?.lines() ?? [])),
		sticky.of(stickyOf(settings)),
		language === undefined ? [] : highlighting(language.id),
		tellDoc,
	];
};

// The state an editor shows a text with, or shows nothing with.
export const codeState = (
	doc: TextDoc | undefined,
	settings: EditorSettings,
	options?: StateOptions,
): EditorState =>
	EditorState.create({
		doc: doc?.text ?? "",
		extensions: codeExtensions(doc, settings, options),
	});

// What a state made with other settings takes to follow these.
export const settingsEffects = (
	settings: EditorSettings,
	state: EditorState,
): StateEffect<unknown>[] => [
	look.reconfigure(settingsLook(settings)),
	indent.reconfigure(indentOf(settings, state.doc.toJSON())),
	vimMode.reconfigure(vimOf(settings)),
	sticky.reconfigure(stickyOf(settings)),
];

// The app's vim settings that are one for every editor.
export const useVimSettings = (settings: EditorSettings) =>
	setVimEscape(
		settings["keyboard.vimEscape"],
		settings["keyboard.vimEscapeTimeout"],
	);

export const createCodeView = (
	parent: HTMLElement,
	state: EditorState,
	vimHost: VimHost,
): EditorView => host(new EditorView({ parent, state }), vimHost);

// Gives an editor made elsewhere what vim's own keys do outside the text.
export const host = (view: EditorView, vimHost: VimHost): EditorView => {
	hostVim(view, vimHost);
	return view;
};

// Has the editor show the text and keeps the two the same: what is typed
// reaches the text, and what changes the text elsewhere, such as the file
// read again from disk, reaches the editor as an edit that can be undone.
// The editor's state is one made for this text, which may have changed since.
export const follow = (view: EditorView, doc: TextDoc) => {
	const edits = textEdits(view.state.doc.toString(), doc.text.toString());
	if (edits.length > 0) {
		view.dispatch({
			changes: edits.map(({ start, end, text }) => ({
				from: start,
				to: end,
				insert: text,
			})),
			annotations: fromDoc.of(true),
		});
	}
	shown.set(view, doc);
	const listening = doc.onChange((changes, origin) => {
		if (origin === view) return;
		view.dispatch({ changes, annotations: fromDoc.of(true) });
	});
	return {
		dispose() {
			listening.dispose();
			if (shown.get(view) === doc) shown.delete(view);
		},
	};
};

// Puts the cursor at a place, selecting what it names, in the middle of the
// editor.
export const goTo = (
	view: EditorView,
	{ line, column = 1, length = 0 }: At,
) => {
	const { doc } = view.state;
	const at = doc.line(Math.min(Math.max(line, 1), doc.lines));
	const anchor = Math.min(at.from + column - 1, at.to);
	view.dispatch({
		selection: { anchor, head: Math.min(anchor + length, at.to) },
		effects: EditorView.scrollIntoView(anchor, { y: "center" }),
	});
};

// Whether a key in the editor is text to it. In its code it is not while vim
// waits for a command's first key, nor without vim in a read-only editor, so
// the leader reaches the app there (docs/spec/07-editor-files-terminal.md).
// The search line and vim's status line, outside the code, always type.
export const takesText = (view: EditorView | undefined) => {
	if (view === undefined || !view.hasFocus) return true;
	const idle = vimIdle(view);
	return idle === undefined ? !view.state.readOnly : !idle;
};

// The lines a selection covers, counted from 1.
export const selectionLines = (state: EditorState) => {
	const { from, to, empty } = state.selection.main;
	const end = state.doc.lineAt(to);
	return {
		empty,
		...selectedLines({
			startLineNumber: state.doc.lineAt(from).number,
			endLineNumber: end.number,
			endColumn: to - end.from + 1,
		}),
	};
};
