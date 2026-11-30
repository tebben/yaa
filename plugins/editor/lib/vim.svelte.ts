// Vim keys in the editor, from monaco-vim. Its status line shows the mode and
// takes what is typed after / and :.
import type { editor } from "monaco-editor/editor";
import { initVimMode, type VimAdapterInstance, VimMode } from "monaco-vim";
import { isVimIdle } from "./vim-idle.ts";

// monaco-vim has one `:w` for every editor, so each editor's save is kept here.
const saves = new WeakMap<editor.ICodeEditor, () => void>();
Object.assign(VimMode.commands, {
	save: (vim: { editor: editor.ICodeEditor }) => saves.get(vim.editor)?.(),
});

export const attachVim = (
	target: editor.IStandaloneCodeEditor,
	status: HTMLElement,
	save: () => void,
): VimAdapterInstance => {
	saves.set(target, save);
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
