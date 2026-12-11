import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { getCM, Vim, vim } from "@replit/codemirror-vim";
import type { VimHost } from "./vim.svelte.ts";
import { isVimIdle } from "./vim-idle.ts";

// Vim keys in CodeMirror, from @replit/codemirror-vim, the code monaco-vim
// was made from: `:w`, the annotation keys and the escape chord are set up
// as for Monaco (vim.svelte.ts).

// The package has one `:w` and one key map for every editor, so each editor's
// host is kept here.
const hosts = new WeakMap<EditorView, VimHost>();

Vim.defineEx("write", "w", (cm) => hosts.get(cm.cm6)?.save());
for (const { keys, command } of [
	{ keys: "]a", command: "review.next" },
	{ keys: "[a", command: "review.previous" },
]) {
	Vim.defineAction(command, (cm) => hosts.get(cm.cm6)?.run(command));
	Vim.mapCommand(keys, "action", command, {}, { context: "normal" });
}

// The keys that leave insert mode like Escape, in every CodeMirror editor.
let escapeChord: string | undefined;
export const setVimEscape = (chord: string, timeout: number) => {
	Vim.setOption("insertModeEscKeysTimeout", timeout);
	if (chord === escapeChord) return;
	if (escapeChord !== undefined) Vim.unmap(escapeChord, "insert");
	escapeChord = chord === "none" ? undefined : chord;
	if (escapeChord !== undefined) Vim.map(escapeChord, "<Esc>", "insert");
};

// Vim keys with their status line under the text.
export const vimKeys = (): Extension => vim({ status: true });

export const hostVim = (view: EditorView, host: VimHost) =>
	hosts.set(view, host);

// Whether vim, when it is on in the editor, waits for a command's first key.
export const vimIdle = (view: EditorView): boolean | undefined => {
	const cm = getCM(view);
	return cm === null ? undefined : isVimIdle(cm);
};
