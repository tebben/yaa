import type { OpenDocument, PanelContext } from "@yaa/plugin-api/ui";
import { editor } from "monaco-editor/editor";
import type { VimAdapterInstance } from "monaco-vim";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { EditorSettings } from "./editor-options.ts";
import {
	applyTheme,
	remeasureFonts,
	settingsOptions,
} from "./monaco.svelte.ts";
import { diffScrollbarOptions } from "./scrollbar.svelte.ts";
import { attachVim, editorTakesText } from "./vim.svelte.ts";

// The diff on screen: the tab it is for, and its two texts.
type Shown = {
	key: string;
	original: editor.ITextModel;
	modified: editor.ITextModel;
	readOnly: boolean;
};

type GoTo = { at?: OpenDocument["at"]; focus?: boolean | undefined };

export const createDiffView = (
	save: () => void,
	captureKeys: PanelContext["captureKeys"],
) => {
	let view = $state.raw<editor.IStandaloneDiffEditor>();
	let settings: EditorSettings | undefined;
	let status: HTMLElement | undefined;
	let vim: VimAdapterInstance | undefined;
	let wanted: Shown | undefined;
	// Where to go in a diff once it shows.
	let going: (GoTo & { key: string }) | undefined;
	const arrive = () => {
		if (going === undefined || going.key !== wanted?.key || !view?.getModel()) {
			return;
		}
		const { at, focus = true } = going;
		going = undefined;
		const side =
			at?.side === "old" ? view.getOriginalEditor() : view.getModifiedEditor();
		if (at !== undefined) {
			const { line, column = 1, length = 0 } = at;
			const range = {
				startLineNumber: line,
				startColumn: column,
				endLineNumber: line,
				endColumn: column + length,
			};
			side.setSelection(range);
			view.layout();
			side.revealRangeInCenter(range);
		}
		if (focus) side.focus();
	};
	const useVim = () => {
		if (view === undefined || status === undefined) return;
		const enabled =
			settings?.["editor.vim"] === true && wanted?.readOnly === false;
		status.hidden = !enabled;
		if (enabled) vim ??= attachVim(view.getModifiedEditor(), status, save);
		else {
			vim?.dispose();
			vim = undefined;
		}
	};
	const configure = (next: EditorSettings) => {
		applyTheme();
		view?.updateOptions({
			...settingsOptions(next),
			readOnly: wanted?.readOnly ?? true,
		});
		useVim();
		remeasureFonts();
	};
	return {
		// The diff's two editors, once it is on the page.
		get original(): editor.ICodeEditor | undefined {
			return view?.getOriginalEditor();
		},
		get modified(): editor.ICodeEditor | undefined {
			return view?.getModifiedEditor();
		},
		attach: ((element: HTMLElement) =>
			untrack(() => {
				if (settings === undefined)
					throw new Error("The editor renders before its settings");
				const text = document.createElement("div");
				text.className = "text";
				status = document.createElement("div");
				status.className = "vim";
				// Monaco and the vim status line take the keys typed in them.
				const released = captureKeys("editor", () => {
					const sides = view && [
						view.getOriginalEditor(),
						view.getModifiedEditor(),
					];
					const focused = sides?.find((side) => side.hasTextFocus());
					// Vim keys are on the modified side only.
					return editorTakesText(
						focused,
						focused === sides?.[1] ? vim : undefined,
					);
				})(element);
				element.replaceChildren(text, status);
				const created = editor.createDiffEditor(text, {
					...diffScrollbarOptions(),
					automaticLayout: true,
					readOnly: true,
					// Where annotations are marked and added.
					glyphMargin: true,
				});
				view = created;
				configure(settings);
				if (wanted !== undefined) {
					created.setModel(wanted);
					created.updateOptions({ readOnly: wanted.readOnly });
				}
				arrive();
				return () => {
					vim?.dispose();
					vim = undefined;
					created.dispose();
					view = undefined;
					status = undefined;
					going = undefined;
					if (typeof released === "function") released();
				};
			})) satisfies Attachment<HTMLElement>,
		configure(next: EditorSettings) {
			settings = next;
			if (view !== undefined) configure(next);
		},
		display(models: typeof wanted) {
			wanted = models;
			if (view === undefined) return;
			view.setModel(models ?? null);
			view.updateOptions({ readOnly: models?.readOnly ?? true });
			useVim();
			arrive();
		},
		// Goes to the diff of the tab `key`, to the place in it if one is
		// given, and focuses it unless told not to; now or once it shows.
		goTo(key: string, to: GoTo = {}) {
			going = { ...to, key };
			arrive();
		},
	};
};
