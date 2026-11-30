import type { PanelContext } from "@yaa/plugin-api/ui";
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

export const createDiffView = (
	save: () => void,
	captureKeys: PanelContext["captureKeys"],
) => {
	let view: editor.IStandaloneDiffEditor | undefined;
	let settings: EditorSettings | undefined;
	let status: HTMLElement | undefined;
	let vim: VimAdapterInstance | undefined;
	let wanted:
		| {
				original: editor.ITextModel;
				modified: editor.ITextModel;
				readOnly: boolean;
		  }
		| undefined;
	// Asked for focus, which waits for the text it goes to.
	let focusing = false;
	const arrive = () => {
		if (!focusing || !view?.getModel()) return;
		focusing = false;
		view.getModifiedEditor().focus();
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
				view = editor.createDiffEditor(text, {
					...diffScrollbarOptions(),
					automaticLayout: true,
					readOnly: true,
				});
				configure(settings);
				if (wanted !== undefined) {
					view.setModel(wanted);
					view.updateOptions({ readOnly: wanted.readOnly });
				}
				return () => {
					vim?.dispose();
					vim = undefined;
					view?.dispose();
					view = undefined;
					status = undefined;
					focusing = false;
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
		// Focuses the diff, now or once it shows.
		focus() {
			focusing = true;
			arrive();
		},
	};
};
