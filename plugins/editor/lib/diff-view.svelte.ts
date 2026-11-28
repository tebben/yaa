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
	const configure = (element: HTMLElement, next: EditorSettings) => {
		applyTheme(element);
		view?.updateOptions({
			...settingsOptions(element, next),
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
					automaticLayout: true,
					readOnly: true,
				});
				configure(element, settings);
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
					if (typeof released === "function") released();
				};
			})) satisfies Attachment<HTMLElement>,
		configure(next: EditorSettings) {
			settings = next;
			const element = view?.getContainerDomNode();
			if (element !== undefined) configure(element, next);
		},
		display(models: typeof wanted) {
			wanted = models;
			if (view === undefined) return;
			view.setModel(models ?? null);
			view.updateOptions({ readOnly: models?.readOnly ?? true });
			useVim();
		},
		focus() {
			view?.getModifiedEditor().focus();
		},
	};
};
