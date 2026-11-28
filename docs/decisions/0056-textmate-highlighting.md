# 0056 Highlighting: TextMate grammars in the editor too

Status: decided, 2026-11-28. Supersedes the grammar part of `0030-editor-monaco.md` and the theme part of `0034-chat-plugin.md`.

Context: Monaco's own grammars have none for Svelte, Vue or TOML, and its TypeScript and JavaScript ones do not read JSX. Chat already highlights these with Shiki.

Decision:
- **One package, `@yaa/syntax`**, holds the grammars, the Shiki highlighter with its JavaScript regex engine, and the table from TextMate scopes to the syntax tokens. Chat and the editor both use it, so code looks the same in both.
- **The editor** runs a grammar through Monaco's tokens provider API, a line at a time, and gives each token a kind that the Monaco theme colours. Lines of 20,000 characters or more stay plain.
- **Rejected: `@shikijs/monaco`.** It replaces `editor.setTheme` and `editor.create`, and fixes its themes when set up, so a change of the tokens would wrap them again.
- **Rejected: `vscode-textmate` with Oniguruma**, which needs WebAssembly that the CSP does not allow. **Rejected: more Monarch grammars**, which would be ours to write and keep.
- **Kept with Monaco:** JSON, which its language service highlights, and the languages `@yaa/syntax` has no grammar for.

Consequences: tokenizing runs on the UI thread and costs more than Monaco's own. Each plugin bundles its own copy of the grammars. Highlighting adds no completion or diagnostics.
