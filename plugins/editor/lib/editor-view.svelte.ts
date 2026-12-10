import type { OpenDocument, PanelContext } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";
import type { VimAdapterInstance } from "monaco-vim";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { editorJumpText } from "./editor-jump-text.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import {
	applyTheme,
	createEditor,
	remeasureFonts,
	settingsOptions,
} from "./monaco.svelte.ts";
import {
	attachVim,
	editorTakesText,
	setEscapeChord,
	type VimHost,
} from "./vim.svelte.ts";

type GoTo = { at?: OpenDocument["at"]; focus?: boolean | undefined };

// The panel's one Monaco editor, showing one file's model at a time and
// coming back to each where it was left, set up by the editor's settings,
// with vim keys, which reach `vimHost`, while they are on. Through
// `captureKeys` the editor takes the keys the app does not keep, and through
// `jumpText` flash jump reads its lines.
export const createEditorView = (
	vimHost: VimHost,
	{ captureKeys, jumpText }: Pick<PanelContext, "captureKeys" | "jumpText">,
) => {
	let view = $state.raw<editor.IStandaloneCodeEditor>();
	const places = new Map<string, editor.ICodeEditorViewState | null>();
	let shown: string | undefined;
	// Where to go in a file once it shows.
	let wanted: { path: string; at: GoTo["at"]; focus: boolean } | undefined;

	const arrive = () => {
		if (view === undefined || wanted === undefined || wanted.path !== shown) {
			return;
		}
		const { at, focus } = wanted;
		wanted = undefined;
		if (at !== undefined) {
			const { line, column = 1, length = 0 } = at;
			const range = {
				startLineNumber: line,
				startColumn: column,
				endLineNumber: line,
				endColumn: column + length,
			};
			view.setSelection(range);
			// Shown only now, the editor has not measured itself yet, and would
			// centre on the size it had while hidden.
			view.layout();
			view.revealRangeInCenter(range);
		}
		if (focus) view.focus();
	};

	// The latest settings, which come before the panel renders.
	let settings: EditorSettings | undefined;
	// The vim status line, and vim keys while the settings have them on.
	let status: HTMLElement | undefined;
	let vim: VimAdapterInstance | undefined;

	const useVim = (on: boolean) => {
		if (view === undefined || status === undefined) return;
		if (settings !== undefined) {
			setEscapeChord(
				settings["keyboard.vimEscape"],
				settings["keyboard.vimEscapeTimeout"],
			);
		}
		status.hidden = !on;
		if (on) vim ??= attachVim(view, status, vimHost);
		else {
			vim?.dispose();
			vim = undefined;
		}
	};

	return {
		// The Monaco editor, once it is on the page.
		get editor(): editor.IStandaloneCodeEditor | undefined {
			return view;
		},
		// Untracked, so setting `view` does not run it again; changed settings
		// go to `configure`.
		attach: ((element) =>
			untrack(() => {
				if (settings === undefined) {
					throw new Error("The editor renders before its settings");
				}
				// Monaco and the vim status line each fill an element of their own.
				const text = document.createElement("div");
				text.className = "text";
				status = document.createElement("div");
				status.className = "vim";
				// Monaco and the vim status line take the keys typed in them.
				const released = captureKeys("editor", () =>
					editorTakesText(view, vim),
				)(element);
				const unread = jumpText(() => view && editorJumpText([view]))(element);
				element.replaceChildren(text, status);
				const created = createEditor(text, settingsOptions(settings));
				view = created;
				useVim(settings["keyboard.vim"]);
				return () => {
					useVim(false);
					view = undefined;
					status = undefined;
					shown = undefined;
					created.dispose();
					if (typeof released === "function") released();
					if (typeof unread === "function") unread();
				};
			})) satisfies Attachment<HTMLElement>,
		// Takes changed settings, and the app's tokens again, which the
		// appearance settings may have changed.
		configure(next: EditorSettings) {
			settings = next;
			if (view === undefined) return;
			applyTheme();
			view.updateOptions(settingsOptions(next));
			remeasureFonts();
			useVim(next["keyboard.vim"]);
		},
		// Shows the file's model, or nothing.
		display(path: string | undefined, model: editor.ITextModel | undefined) {
			if (view === undefined) return;
			if (model === undefined) {
				if (shown !== undefined) places.set(shown, view.saveViewState());
				view.setModel(null);
				shown = undefined;
				return;
			}
			if (view.getModel() !== model) {
				if (shown !== undefined && shown !== path) {
					places.set(shown, view.saveViewState());
				}
				view.setModel(model);
				shown = path;
				if (path !== undefined) {
					view.restoreViewState(places.get(path) ?? null);
				}
			}
			arrive();
		},
		// Goes to the file, to the place in it if one is given, and focuses the
		// editor unless told not to; now or once the file shows.
		goTo(path: string, { at, focus = true }: GoTo = {}) {
			wanted = { path, at, focus };
			arrive();
		},
		focus() {
			view?.focus();
		},
	};
};

export type EditorView = ReturnType<typeof createEditorView>;
