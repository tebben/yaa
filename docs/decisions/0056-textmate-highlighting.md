# 0056 Highlighting: TextMate grammars in the editor too

Status: decided, 2026-11-28; how the editor runs the grammars changed with its library on 2026-12-11 (`0030-editor-codemirror.md`). Supersedes the theme part of `0034-chat-plugin.md`.

Context: the editor needs grammars for the languages projects are written in, Svelte, Vue, TOML and JSX among them. Chat already highlights these with Shiki.

Decision:
- **One package, `@yaa/syntax`**, holds the grammars, the Shiki highlighter with its JavaScript regex engine, and the table from TextMate scopes to the syntax tokens. Chat and the editor both use it, so code looks the same in both.
- **The editor** runs a grammar a line at a time in a CodeMirror view plugin, and gives each token a kind that a class colours from the app's tokens. It keeps the grammar's state at the end of every line read so far, reads on from the first edited line, and marks only the lines on screen; lines above the screen are read in 15 ms slices, so a jump far into a long file shows plain text for a moment. Lines of 20,000 characters or more stay plain. The same pass counts brackets outside strings and comments, for colouring them in pairs.
- **Rejected: `vscode-textmate` with Oniguruma**, which needs WebAssembly that the CSP does not allow. **Rejected: CodeMirror's Lezer grammars**, a second set that would colour code differently from chat.
- **JSON** is highlighted by its grammar like any other language. A language `@yaa/syntax` has no grammar for shows as plain text.

Consequences: tokenizing runs on the UI thread. Each plugin bundles its own copy of the grammars. Highlighting adds no completion or diagnostics.
