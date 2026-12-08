// Monaco with highlighting for its languages and no language services but
// JSON's, which highlights it (docs/decisions/0030-editor-monaco.md,
// docs/decisions/0056-textmate-highlighting.md).
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/register.all";
import "monaco-editor/languages/features/json/register";
import { fontStack } from "@yaa/ui";
import { editor, KeyCode, Range, Uri } from "monaco-editor/editor";
import startEditorWorker from "monaco-editor/editor/editor.worker?worker";
import startJsonWorker from "monaco-editor/languages/features/json/json.worker?worker";
import { type EditorSettings, editorOptions } from "./editor-options.ts";
import { registerLanguages } from "./languages.ts";
import { scrollbarOptions } from "./scrollbar.svelte.ts";
import { textEdits } from "./text-edits.ts";
import { themeFromTokens } from "./theme.svelte.ts";

self.MonacoEnvironment = {
	getWorker: (_id, label) =>
		label === "json" ? startJsonWorker() : startEditorWorker(),
};

registerLanguages();

const THEME = "yaa";
let models = 0;

// A model for a file's text; its language follows from the path. Each has an
// address of its own, as two panels may hold one file for a moment.
export const createModel = (
	worktree: string,
	path: string,
	text: string,
): editor.ITextModel => {
	models += 1;
	return editor.createModel(
		text,
		undefined,
		Uri.from({
			scheme: "yaa",
			authority: worktree,
			path: `/${path}`,
			query: String(models),
		}),
	);
};

// Makes `text` the model's with the smallest edits, as one step that can be
// undone, so editors keep their cursor, folds and place in what did not
// change. Does nothing when the model already has it.
export const updateText = (model: editor.ITextModel, text: string) => {
	// As the model holds text: no byte order mark, and its own line breaks.
	const next = text.replace(/^﻿/, "").replace(/\r\n?|\n/g, model.getEOL());
	const edits = textEdits(model.getValue(), next).map((edit) => ({
		range: Range.fromPositions(
			model.getPositionAt(edit.start),
			model.getPositionAt(edit.end),
		),
		text: edit.text,
	}));
	if (edits.length === 0) return;
	model.pushStackElement();
	model.pushEditOperations([], edits, () => null);
	model.pushStackElement();
};

// Takes the app's tokens again, after a theme or a setting changed them.
// Monaco has one theme for every editor on the page.
export const applyTheme = () => {
	editor.defineTheme(THEME, themeFromTokens());
	editor.setTheme(THEME);
};

// Monaco's options from the editor's settings, with the app's code font where
// the settings name none.
export const settingsOptions = (settings: EditorSettings) =>
	editorOptions(
		settings,
		fontStack(
			settings["editor.fontFamily"],
			getComputedStyle(document.documentElement)
				.getPropertyValue("--font-mono")
				.trim(),
		),
	);

// Measured before the font arrived, every column would be off.
export const remeasureFonts = () =>
	void document.fonts.ready.then(() => editor.remeasureFonts());

// Shift F10 opens the panel's context menu at the cursor, as the Menu key
// does, which Monaco would otherwise take for its own menu.
export const menuOnShiftF10 = (on: editor.ICodeEditor) => {
	on.onKeyDown((event) => {
		if (
			event.keyCode !== KeyCode.F10 ||
			!event.shiftKey ||
			event.ctrlKey ||
			event.altKey ||
			event.metaKey
		) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const position = on.getPosition();
		const node = on.getDomNode();
		const at = position && on.getScrolledVisiblePosition(position);
		if (!node || !at) return;
		const box = node.getBoundingClientRect();
		const target =
			document.activeElement instanceof HTMLElement &&
			node.contains(document.activeElement)
				? document.activeElement
				: node;
		target.dispatchEvent(
			new MouseEvent("contextmenu", {
				bubbles: true,
				cancelable: true,
				clientX: box.left + at.left,
				clientY: box.top + at.top + at.height,
			}),
		);
	});
};

export const createEditor = (
	element: HTMLElement,
	options: editor.IEditorOptions & editor.IGlobalEditorOptions,
): editor.IStandaloneCodeEditor => {
	applyTheme();
	const created = editor.create(element, {
		...options,
		...scrollbarOptions(),
		model: null,
		theme: THEME,
		automaticLayout: true,
		// Menus and hovers would otherwise be cut off at the panel's edge.
		fixedOverflowWidgets: true,
		// Where annotations are marked and added.
		glyphMargin: true,
		// The panel's own context menu shows in place of Monaco's.
		contextmenu: false,
	});
	menuOnShiftF10(created);
	remeasureFonts();
	return created;
};
