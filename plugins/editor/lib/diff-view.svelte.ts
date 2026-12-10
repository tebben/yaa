import type { OpenDocument, PanelContext } from "@yaa/plugin-api/ui";
import { editor } from "monaco-editor/editor";
import type { VimAdapterInstance } from "monaco-vim";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { editorJumpText } from "./editor-jump-text.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import {
	applyTheme,
	menuOnShiftF10,
	remeasureFonts,
	settingsOptions,
} from "./monaco.svelte.ts";
import { diffScrollbarOptions } from "./scrollbar.svelte.ts";
import {
	attachVim,
	editorTakesText,
	setEscapeChord,
	type VimHost,
} from "./vim.svelte.ts";

// The diff on screen: the tab it is for, and its two texts.
type Shown = {
	key: string;
	original: editor.ITextModel;
	modified: editor.ITextModel;
	readOnly: boolean;
};

type Side = {
	editor: editor.IStandaloneCodeEditor;
	status: HTMLElement;
	vim?: VimAdapterInstance | undefined;
};

type GoTo = { at?: OpenDocument["at"]; focus?: boolean | undefined };

export const createDiffView = (
	vimHost: VimHost,
	{ captureKeys, jumpText }: Pick<PanelContext, "captureKeys" | "jumpText">,
) => {
	let view = $state.raw<editor.IStandaloneDiffEditor>();
	let settings: EditorSettings | undefined;
	// Each side's editor with its own vim keys and status line, of which the
	// one for the side last focused shows.
	let sides: Side[] = [];
	let focused: Side | undefined;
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
	const showStatus = () => {
		for (const side of sides) {
			side.status.hidden = side.vim === undefined || side !== focused;
		}
	};
	// Vim moves through a read-only side too, where it changes nothing.
	const useVim = () => {
		if (settings !== undefined) {
			setEscapeChord(
				settings["keyboard.vimEscape"],
				settings["keyboard.vimEscapeTimeout"],
			);
		}
		for (const side of sides) {
			if (settings?.["keyboard.vim"] === true) {
				side.vim ??= attachVim(side.editor, side.status, vimHost);
			} else leaveVim(side);
		}
		showStatus();
	};
	const leaveVim = (side: Side) => {
		side.vim?.dispose();
		side.vim = undefined;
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
				const statuses = [0, 1].map(() => {
					const status = document.createElement("div");
					status.className = "vim";
					return status;
				});
				// Monaco and the vim status lines take the keys typed in them.
				const released = captureKeys("editor", () => {
					const side = sides.find((one) => one.editor.hasTextFocus());
					return editorTakesText(side?.editor, side?.vim);
				})(element);
				const unread = jumpText(() =>
					editorJumpText(sides.map((side) => side.editor)),
				)(element);
				element.replaceChildren(text, ...statuses);
				const created = editor.createDiffEditor(text, {
					...diffScrollbarOptions(),
					automaticLayout: true,
					readOnly: true,
					// Where annotations are marked and added.
					glyphMargin: true,
					// The panel's own context menu shows in place of Monaco's.
					contextmenu: false,
				});
				view = created;
				menuOnShiftF10(created.getOriginalEditor());
				menuOnShiftF10(created.getModifiedEditor());
				sides = [created.getOriginalEditor(), created.getModifiedEditor()].map(
					(side, index) => {
						const status = statuses[index];
						if (status === undefined) throw new Error("A side has no status");
						return { editor: side, status };
					},
				);
				focused = sides[1];
				for (const side of sides) {
					side.editor.onDidFocusEditorText(() => {
						focused = side;
						showStatus();
					});
				}
				configure(settings);
				if (wanted !== undefined) {
					created.setModel(wanted);
					created.updateOptions({ readOnly: wanted.readOnly });
				}
				arrive();
				return () => {
					sides.forEach(leaveVim);
					sides = [];
					focused = undefined;
					created.dispose();
					view = undefined;
					going = undefined;
					if (typeof released === "function") released();
					if (typeof unread === "function") unread();
				};
			})) satisfies Attachment<HTMLElement>,
		configure(next: EditorSettings) {
			settings = next;
			if (view !== undefined) configure(next);
		},
		display(models: typeof wanted) {
			// Another diff starts vim afresh, so none opens in a mode that types.
			if (models?.key !== wanted?.key) sides.forEach(leaveVim);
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
