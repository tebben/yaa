import type { EditorState, Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { OpenDocument, PanelContext } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import {
	codeState,
	createCodeView,
	follow,
	goTo,
	settingsEffects,
	takesText,
	useVimSettings,
} from "./code-editor.svelte.ts";
import { editorJumpText } from "./editor-jump-text.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import { scrollMarks } from "./scroll-marks.svelte.ts";
import type { TextDoc } from "./text-doc.svelte.ts";
import type { VimHost } from "./vim.svelte.ts";

export type GoTo = { at?: OpenDocument["at"]; focus?: boolean | undefined };

// A file as the editor left it: its state, which has its undo history,
// cursor and folds, and where it was scrolled to.
type Kept = {
	doc: TextDoc;
	state: EditorState;
	scroll: ReturnType<EditorView["scrollSnapshot"]>;
};

// The panel's one editor for files, showing one file's text at a time and
// coming back to each as it was left, set up by the editor's settings, with
// vim keys, which reach `vimHost`, while they are on. `extra` is what the
// editor has beside what every editor has. Through `captureKeys` the editor
// takes the keys the app does not keep, and through `jumpText` flash jump
// reads its lines.
export const createFileView = (
	vimHost: VimHost,
	{ captureKeys, jumpText }: Pick<PanelContext, "captureKeys" | "jumpText">,
	extra: () => Extension,
) => {
	let view = $state.raw<EditorView>();
	// The text on screen, once the editor shows it.
	let shown = $state.raw<TextDoc>();
	let shownPath: string | undefined;
	let following: { dispose(): void } | undefined;
	const kept = new Map<string, Kept>();
	// Where to go in a file once it shows.
	let wanted: { path: string; at: GoTo["at"]; focus: boolean } | undefined;
	// The latest settings, which come before the panel renders.
	let settings: EditorSettings | undefined;

	const current = () => {
		if (settings === undefined) {
			throw new Error("The editor renders before its settings");
		}
		return settings;
	};

	const arrive = (on: EditorView) => {
		if (wanted === undefined || wanted.path !== shownPath) return;
		const { at, focus } = wanted;
		wanted = undefined;
		if (at !== undefined) goTo(on, at);
		if (focus) on.focus();
	};

	// Keeps the file on screen as it is, for when it shows again.
	const leave = (on: EditorView) => {
		following?.dispose();
		following = undefined;
		if (shownPath !== undefined && shown !== undefined) {
			kept.set(shownPath, {
				doc: shown,
				state: on.state,
				scroll: on.scrollSnapshot(),
			});
		}
		shownPath = undefined;
	};

	return {
		// The editor, once it is on the page.
		get view(): EditorView | undefined {
			return view;
		},
		get shown(): TextDoc | undefined {
			return shown;
		},
		// Untracked, so setting `view` does not run it again; changed settings
		// go to `configure`.
		attach: ((element) =>
			untrack(() => {
				const created = createCodeView(
					element,
					codeState(undefined, current()),
					vimHost,
				);
				const released = captureKeys("editor", () => takesText(created))(
					element,
				);
				const unread = jumpText(() => editorJumpText([created]))(element);
				view = created;
				return () => {
					leave(created);
					view = undefined;
					shown = undefined;
					created.destroy();
					if (typeof released === "function") released();
					if (typeof unread === "function") unread();
				};
			})) satisfies Attachment<HTMLElement>,
		// Takes changed settings; the files not on screen take them when they
		// show again.
		configure(next: EditorSettings) {
			settings = next;
			useVimSettings(next);
			view?.dispatch({ effects: settingsEffects(next, view.state) });
		},
		// Shows the file's text, or nothing.
		display(path: string | undefined, doc: TextDoc | undefined) {
			const on = view;
			if (on === undefined) return;
			if (path === undefined || doc === undefined) {
				if (untrack(() => shown) === undefined) return;
				leave(on);
				on.setState(codeState(undefined, current()));
				shown = undefined;
				return;
			}
			if (untrack(() => shown) !== doc || shownPath !== path) {
				leave(on);
				const left = kept.get(path);
				if (left?.doc === doc) {
					on.setState(left.state);
					on.dispatch({
						effects: [...settingsEffects(current(), left.state), left.scroll],
					});
				} else {
					on.setState(
						codeState(doc, current(), { extra: [scrollMarks, extra()] }),
					);
				}
				following = follow(on, doc);
				shownPath = path;
				shown = doc;
			}
			arrive(on);
		},
		// Goes to the file, to the place in it if one is given, and focuses the
		// editor unless told not to; now or once the file shows.
		goTo(path: string, { at, focus = true }: GoTo = {}) {
			wanted = { path, at, focus };
			if (view !== undefined) arrive(view);
		},
		focus() {
			view?.focus();
		},
		// Lets go of what is kept of a file no tab shows.
		forget(path: string) {
			kept.delete(path);
		},
	};
};

export type FileView = ReturnType<typeof createFileView>;
