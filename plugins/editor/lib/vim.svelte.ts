// Vim keys in the editor, from monaco-vim. Its status line shows the mode and
// takes what is typed after / and :.
import type { editor } from "monaco-editor/editor";
import { initVimMode, type VimAdapterInstance, VimMode } from "monaco-vim";
import { isVimIdle } from "./vim-idle.ts";

// What vim's own keys do outside the text: `:w` saves, and `]a` and `[a`
// step through the worktree's open annotations with the review panel's
// commands (docs/spec/14-review.md).
export type VimHost = {
	save(): void;
	run(command: string): void;
};

// monaco-vim has one `:w` and one key map for every editor, so each editor's
// host is kept here.
const hosts = new WeakMap<editor.ICodeEditor, VimHost>();
type Adapter = { editor: editor.ICodeEditor };
Object.assign(VimMode.commands, {
	save: (vim: Adapter) => hosts.get(vim.editor)?.save(),
});

// The part of CodeMirror's vim API monaco-vim has but does not type.
type VimApi = {
	defineAction(name: string, action: (adapter: Adapter) => void): void;
	mapCommand(
		keys: string,
		type: "action",
		name: string,
		args: object,
		extra: { context: "normal" },
	): void;
	map(keys: string, to: string, context: "insert"): void;
	unmap(keys: string, context: "insert"): void;
	setOption(name: "insertModeEscKeysTimeout", value: number): void;
};
const isVimApi = (value: unknown): value is VimApi =>
	typeof value === "object" &&
	value !== null &&
	"defineAction" in value &&
	typeof value.defineAction === "function" &&
	"mapCommand" in value &&
	typeof value.mapCommand === "function" &&
	"map" in value &&
	typeof value.map === "function" &&
	"unmap" in value &&
	typeof value.unmap === "function" &&
	"setOption" in value &&
	typeof value.setOption === "function";

const ANNOTATION_KEYS = [
	{ keys: "]a", command: "review.next" },
	{ keys: "[a", command: "review.previous" },
] as const;
const vimApi = "Vim" in VimMode ? VimMode.Vim : undefined;
if (isVimApi(vimApi)) {
	for (const { keys, command } of ANNOTATION_KEYS) {
		vimApi.defineAction(command, (vim) => hosts.get(vim.editor)?.run(command));
		vimApi.mapCommand(keys, "action", command, {}, { context: "normal" });
	}
}

// The keys that leave insert mode like Escape, in every editor: vim's key map
// is shared. Changing them drops the previous chord first.
let escapeChord: string | undefined;
export const setEscapeChord = (chord: string, timeout: number) => {
	if (!isVimApi(vimApi)) return;
	vimApi.setOption("insertModeEscKeysTimeout", timeout);
	if (chord === escapeChord) return;
	if (escapeChord !== undefined) vimApi.unmap(escapeChord, "insert");
	escapeChord = chord === "none" ? undefined : chord;
	if (escapeChord !== undefined) vimApi.map(escapeChord, "<Esc>", "insert");
};

export const attachVim = (
	target: editor.IStandaloneCodeEditor,
	status: HTMLElement,
	host: VimHost,
): VimAdapterInstance => {
	hosts.set(target, host);
	return initVimMode(target, status);
};

// Whether a key in the editor is text to it. In its code it is not while vim
// waits for a command's first key, nor without vim in a read-only editor, so
// the leader reaches the app there (docs/spec/07-editor-files-terminal.md).
// The find box and vim's status line, outside the code, always type.
export const editorTakesText = (
	target: editor.ICodeEditor | undefined,
	vim: VimAdapterInstance | undefined,
) => {
	if (target?.hasTextFocus() !== true) return true;
	if (vim !== undefined) return !isVimIdle(vim);
	return target.getRawOptions().readOnly !== true;
};
