import { errorMessage } from "@yaa/contracts/errors";
import type { OpenDocument, PanelContext } from "@yaa/plugin-api/ui";
import type { editor } from "monaco-editor/editor";
import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { DiffEditor, DiffSides, FileEditor } from "./cm-editor.svelte.ts";
import type { EditorSettings } from "./editor-options.ts";
import type { VimHost } from "./vim.svelte.ts";

type GoTo = { at?: OpenDocument["at"]; focus?: boolean | undefined };

// The panel's CodeMirror 6 editors, which show in place of Monaco's while
// the `editor.engine` setting says so
// (docs/decisions/0120-codemirror-prototype.md): one for a file's text and
// one for a diff. CodeMirror's code loads when one of them first renders.
export const createCodeMirrorViews = (
	vimHost: VimHost,
	{ captureKeys }: Pick<PanelContext, "captureKeys">,
) => {
	let settings: EditorSettings | undefined;
	let problem = $state<string>();
	const load = () => import("./cm-editor.svelte.ts");
	const failed = (reason: unknown) => {
		problem = `CodeMirror did not load: ${errorMessage(reason)}`;
	};

	let file: FileEditor | undefined;
	let text: { path: string; model: editor.ITextModel } | undefined;
	// Where to go in a file once it shows.
	let wanted: (GoTo & { path: string }) | undefined;
	const arrive = () => {
		if (file === undefined || wanted === undefined) return;
		if (wanted.path !== text?.path) return;
		const { at, focus = true } = wanted;
		wanted = undefined;
		if (at !== undefined) file.goTo(at);
		if (focus) file.focus();
	};

	let diff: DiffEditor | undefined;
	let sides: DiffSides | undefined;
	// Where to go in a diff once it shows.
	let going: (GoTo & { key: string }) | undefined;
	const arriveInDiff = () => {
		if (diff === undefined || going === undefined) return;
		if (going.key !== sides?.key) return;
		const { at, focus = true } = going;
		going = undefined;
		diff.goTo(at, focus);
	};

	return {
		get problem() {
			return problem;
		},
		attachFile: ((element) =>
			untrack(() => {
				let gone = false;
				let made: FileEditor | undefined;
				const released = captureKeys(
					"editor",
					() => made?.takesText() ?? true,
				)(element);
				void load().then(({ createFileEditor }) => {
					if (gone || settings === undefined) return;
					made = createFileEditor(element, vimHost, settings);
					file = made;
					made.show(text?.path, text?.model);
					arrive();
				}, failed);
				return () => {
					gone = true;
					if (file === made) file = undefined;
					made?.destroy();
					if (typeof released === "function") released();
				};
			})) satisfies Attachment<HTMLElement>,
		attachDiff: ((element) =>
			untrack(() => {
				let gone = false;
				let made: DiffEditor | undefined;
				const released = captureKeys(
					"editor",
					() => made?.takesText() ?? true,
				)(element);
				void load().then(({ createDiffEditor }) => {
					if (gone || settings === undefined) return;
					made = createDiffEditor(element, vimHost, settings);
					diff = made;
					made.show(sides);
					arriveInDiff();
				}, failed);
				return () => {
					gone = true;
					if (diff === made) diff = undefined;
					made?.destroy();
					if (typeof released === "function") released();
				};
			})) satisfies Attachment<HTMLElement>,
		configure(next: EditorSettings) {
			settings = next;
			file?.configure(next);
			diff?.configure(next);
		},
		// Shows the file's text, or nothing.
		display(path: string | undefined, model: editor.ITextModel | undefined) {
			text =
				path === undefined || model === undefined ? undefined : { path, model };
			file?.show(text?.path, text?.model);
			arrive();
		},
		displayDiff(next: DiffSides | undefined) {
			sides = next;
			diff?.show(next);
			arriveInDiff();
		},
		// Goes to the file, to the place in it if one is given, and focuses the
		// editor unless told not to; now or once the file shows.
		goTo(path: string, to: GoTo = {}) {
			wanted = { ...to, path };
			arrive();
		},
		goToDiff(key: string, to: GoTo = {}) {
			going = { ...to, key };
			arriveInDiff();
		},
		focus() {
			file?.focus();
		},
	};
};
