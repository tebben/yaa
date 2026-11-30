// Monaco with highlighting for its languages and no language services but
// JSON's, which highlights it (docs/decisions/0030-editor-monaco.md,
// docs/decisions/0056-textmate-highlighting.md).
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/register.all";
import "monaco-editor/languages/features/json/register";
import { fontStack } from "@yaa/ui";
import { editor, Uri } from "monaco-editor/editor";
import startEditorWorker from "monaco-editor/editor/editor.worker?worker";
import startJsonWorker from "monaco-editor/languages/features/json/json.worker?worker";
import { type EditorSettings, editorOptions } from "./editor-options.ts";
import { registerLanguages } from "./languages.ts";
import { scrollbarOptions } from "./scrollbar.svelte.ts";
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
	});
	remeasureFonts();
	return created;
};
