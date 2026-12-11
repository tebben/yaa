import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { getCM, Vim, vim } from "@replit/codemirror-vim";
import { isVimIdle } from "./vim-idle.ts";

// Vim keys in the editor, from @replit/codemirror-vim
// (docs/decisions/0031-editor-vim-keys.md). Its status line, under the text,
// shows the mode and takes what is typed after / and :.

// What vim's own keys do outside the text: `:w` saves, and `]a` and `[a`
// step through the worktree's open annotations with the review panel's
// commands (docs/spec/14-review.md).
export type VimHost = {
	save(): void;
	run(command: string): void;
};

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

// The keys that leave insert mode like Escape, in every editor: vim's key map
// is shared. Changing them drops the previous chord first.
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
