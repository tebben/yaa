# 0031 Vim keys in the editor: @replit/codemirror-vim, patched

Status: decided, 2026-11-26; the package changed with the editor's library on 2026-12-11 (`0030-editor-codemirror.md`).

Context: the editor gets vim keys, on by default.

Decision: `@replit/codemirror-vim` 6.4.0, the CodeMirror 6 port of the vim mode CodeMirror 5 had. Modes, the status line under the text, `:w`, the `]a` and `[a` annotation keys and the escape chord are set up through its typed API. Its key map and `:` commands are one for every editor, so each editor's own doings (saving, running a command) are looked up by the editor that took the key.

Two things have no API:
- Whether vim waits for a command's first key, which decides whether a key is text (`0051-key-precedence-and-editor-keys.md`), is read from the adapter's state and checked by shape (`plugins/editor/lib/vim-idle.ts`).
- Its core, `@replit/codemirror-vim-core` 0.1.0, carries a pnpm patch (`patches/`) for read-only text (`0073-vim-keys-in-read-only-text.md`).

The keys that reach vim are set by `0051-key-precedence-and-editor-keys.md`.

Rejected: `monaco-vim` 0.4.4, used while the editor was Monaco. It was developed against Monaco 0.33 and needed a patch for its imports, its build and its indenting.

Consequences: an update of the vim package has to re-check the patch and the state's shape; a test covers the shape. The app's `keyboard.vim` setting switches the keys off (`docs/spec/01-ui-layout-theming.md`).
