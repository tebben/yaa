import {
	defaultKeymap,
	history,
	historyKeymap,
	indentWithTab,
} from "@codemirror/commands";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { MergeView } from "@codemirror/merge";
import {
	highlightSelectionMatches,
	search,
	searchKeymap,
} from "@codemirror/search";
import {
	Compartment,
	EditorState,
	type Extension,
	type StateEffect,
} from "@codemirror/state";
import {
	drawSelection,
	EditorView,
	keymap,
	type ViewUpdate,
} from "@codemirror/view";
import type { OpenDocument } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";
import { highlighting, highlightTheme } from "./cm-highlight.svelte.ts";
import {
	numbersExtension,
	settingsExtension,
	tokenTheme,
} from "./cm-settings.svelte.ts";
import { bindModel, type ModelBinding, modelText } from "./cm-sync.svelte.ts";
import { hostVim, setVimEscape, vimIdle, vimKeys } from "./cm-vim.svelte.ts";
import { codeFont } from "./code-font.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import { grammarOf } from "./languages.ts";
import type { VimHost } from "./vim.svelte.ts";

// The CodeMirror 6 editors of the prototype
// (docs/decisions/0120-codemirror-prototype.md): one for a file's text and
// one for a diff's two sides. The panel loads this module when the
// `editor.engine` setting first asks for it.

type At = NonNullable<OpenDocument["at"]>;

// What the settings decide, changed in every state that has them.
const look = new Compartment();
const numbers = new Compartment();
const vimMode = new Compartment();

const extensions = (
	settings: EditorSettings,
	{
		model,
		readOnly,
		onUpdate,
	}: {
		model: editor.ITextModel | undefined;
		readOnly: boolean;
		onUpdate(update: ViewUpdate): void;
	},
): Extension => {
	const grammar = model && grammarOf(model.getLanguageId());
	return [
		// Before the other keys, which vim's take precedence over.
		vimMode.of(settings["keyboard.vim"] ? vimKeys() : []),
		history(),
		drawSelection(),
		indentOnInput(),
		bracketMatching(),
		highlightSelectionMatches(),
		search(),
		keymap.of([
			...defaultKeymap,
			...historyKeymap,
			...searchKeymap,
			indentWithTab,
		]),
		EditorState.readOnly.of(readOnly),
		tokenTheme,
		highlightTheme,
		look.of(settingsExtension(settings, codeFont(settings))),
		numbers.of(numbersExtension(settings)),
		grammar === undefined ? [] : highlighting(grammar),
		EditorView.updateListener.of((update) => {
			onUpdate(update);
			// Relative numbers count from the cursor's line.
			if (
				settings["editor.lineNumbers"] === "relative" &&
				(update.selectionSet || update.docChanged) &&
				lineOf(update.startState) !== lineOf(update.state)
			) {
				update.view.dispatch({
					effects: numbers.reconfigure(numbersExtension(settings)),
				});
			}
		}),
	];
};

const lineOf = (state: EditorState) =>
	state.doc.lineAt(state.selection.main.head).number;

const reconfigured = (settings: EditorSettings) => [
	look.reconfigure(settingsExtension(settings, codeFont(settings))),
	numbers.reconfigure(numbersExtension(settings)),
	vimMode.reconfigure(settings["keyboard.vim"] ? vimKeys() : []),
];

const useEscape = (settings: EditorSettings) =>
	setVimEscape(
		settings["keyboard.vimEscape"],
		settings["keyboard.vimEscapeTimeout"],
	);

const goTo = (view: EditorView, { line, column = 1, length = 0 }: At) => {
	const { doc } = view.state;
	const at = doc.line(Math.min(Math.max(line, 1), doc.lines));
	const anchor = Math.min(at.from + column - 1, at.to);
	view.dispatch({
		selection: { anchor, head: Math.min(anchor + length, at.to) },
		effects: EditorView.scrollIntoView(anchor, { y: "center" }),
	});
};

// Whether a key in the editor is text to it, as for Monaco
// (`editorTakesText` in vim.svelte.ts). Its search and vim lines, outside
// the code, always type.
const takesText = (view: EditorView | undefined, settings: EditorSettings) => {
	if (view === undefined || !view.hasFocus) return true;
	const idle = settings["keyboard.vim"] ? vimIdle(view) : undefined;
	return idle === undefined ? !view.state.readOnly : !idle;
};

export const createFileEditor = (
	parent: HTMLElement,
	host: VimHost,
	initial: EditorSettings,
) => {
	let settings = initial;
	let shown: { path: string; model: editor.ITextModel } | undefined;
	let binding: ModelBinding | undefined;
	// Each file's state as it was left, with its undo history, and where it
	// was scrolled to.
	const left = new Map<
		string,
		{ state: EditorState; scroll: StateEffect<unknown> }
	>();
	const stateOf = (model: editor.ITextModel | undefined) =>
		EditorState.create({
			doc: model === undefined ? "" : modelText(model),
			extensions: extensions(settings, {
				model,
				readOnly: model === undefined,
				onUpdate: (update) => binding?.push(update),
			}),
		});
	useEscape(settings);
	const view = new EditorView({ parent, state: stateOf(undefined) });
	hostVim(view, host);

	return {
		configure(next: EditorSettings) {
			settings = next;
			useEscape(next);
			// States made from the old settings would bring them back.
			left.clear();
			view.dispatch({ effects: reconfigured(next) });
		},
		// Shows the file's text, or nothing.
		show(path: string | undefined, model: editor.ITextModel | undefined) {
			if (shown?.path === path && shown?.model === model) return;
			if (shown !== undefined) {
				left.set(shown.path, {
					state: view.state,
					scroll: view.scrollSnapshot(),
				});
			}
			binding?.dispose();
			binding = undefined;
			shown = undefined;
			if (path === undefined || model === undefined) {
				view.setState(stateOf(undefined));
				return;
			}
			const kept = left.get(path);
			if (
				kept !== undefined &&
				kept.state.doc.toString() === modelText(model)
			) {
				view.setState(kept.state);
				view.dispatch({ effects: kept.scroll });
			} else view.setState(stateOf(model));
			shown = { path, model };
			binding = bindModel(view, model);
		},
		goTo: (at: At) => goTo(view, at),
		focus: () => view.focus(),
		takesText: () => takesText(view, settings),
		destroy() {
			binding?.dispose();
			view.destroy();
		},
	};
};

export type FileEditor = ReturnType<typeof createFileEditor>;

// What a diff compares: the tab it is for, and its two texts.
export type DiffSides = {
	key: string;
	original: editor.ITextModel;
	modified: editor.ITextModel;
	readOnly: boolean;
};

export const createDiffEditor = (
	parent: HTMLElement,
	host: VimHost,
	initial: EditorSettings,
) => {
	let settings = initial;
	let shown: DiffSides | undefined;
	let merge: MergeView | undefined;
	let binding: ModelBinding | undefined;
	const close = () => {
		binding?.dispose();
		binding = undefined;
		merge?.destroy();
		merge = undefined;
	};
	const open = (sides: DiffSides) => {
		useEscape(settings);
		const made = new MergeView({
			parent,
			a: {
				doc: modelText(sides.original),
				extensions: extensions(settings, {
					model: sides.original,
					readOnly: true,
					onUpdate: () => undefined,
				}),
			},
			b: {
				doc: modelText(sides.modified),
				extensions: extensions(settings, {
					model: sides.modified,
					readOnly: sides.readOnly,
					onUpdate: (update) => binding?.push(update),
				}),
			},
		});
		merge = made;
		hostVim(made.a, host);
		hostVim(made.b, host);
		// The new side follows its file, which may be edited elsewhere.
		binding = bindModel(made.b, sides.modified);
	};

	return {
		configure(next: EditorSettings) {
			settings = next;
			if (shown === undefined) return;
			close();
			open(shown);
		},
		show(sides: DiffSides | undefined) {
			if (
				shown?.key === sides?.key &&
				shown?.original === sides?.original &&
				shown?.modified === sides?.modified &&
				shown?.readOnly === sides?.readOnly
			) {
				return;
			}
			close();
			shown = sides;
			if (sides !== undefined) open(sides);
		},
		// The old side when the place names it, otherwise the new one.
		goTo(at: At | undefined, focus: boolean) {
			const side = at?.side === "old" ? merge?.a : merge?.b;
			if (side === undefined) return;
			if (at !== undefined) goTo(side, at);
			if (focus) side.focus();
		},
		takesText: () =>
			takesText(
				[merge?.a, merge?.b].find((side) => side?.hasFocus),
				settings,
			),
		destroy: close,
	};
};

export type DiffEditor = ReturnType<typeof createDiffEditor>;
