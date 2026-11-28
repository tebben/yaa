# Text search popup (M3 step 8)

A work plan for the agents that build `docs/plan.md` M3 step 8. It replaces the "results panel" of that step and of `docs/spec/11-platform-services.md` with a popup, as the user asked. Follow `AGENTS.md` and `docs/rules/`. Move each behaviour into its owning spec in the task that builds it, and delete this file in the last task.

## What the user asked for

- No new panel and no panel bar icon.
- Ctrl Shift S opens a popup, like the grep picker in LazyVim.
- Left side: the search field, with the matches below it.
- Right side: a read-only editor showing the selected match's file, with the matches highlighted, scrolled to the selected one.

## Behaviour

```
┌──────────── Search  [Aa][W][.*][H][I] ─┐ ┌────────────── editor-panel.svelte.ts ────┐
│ > openDocument                  14     │ │  86  const openMarkdownFile = …          │
│ ────────────────────────────────────── │ │  87                                      │
│ ts packages/…/ui.ts:198:2   openDocum… │ │  88▌ panel.openDocument({ target })      │
│ ts plugins/…/editor-pa…:88:8  panel.o… │ │  89                                      │
│ ts plugins/…/git-panel.svelte.ts:61:9  │ │  90  …                                   │
└────────────────────────────────────────┘ └──────────────────────────────────────────┘
```

The popup covers the window inside the `modalInset` space, over the same dimmed backdrop as the palette, in two columns of equal width. Colours, spacing, radius and shadow come from tokens.

**Opening and closing**

- Ctrl Shift S, or Search in files in the palette, opens it whenever a worktree's grid is on screen, with focus anywhere, Monaco and the terminal included.
- Escape or a click on the backdrop closes it and gives focus back to where it was.
- Focus stays in the search field the whole time. Clicking a row or the preview does not take it.

**Searching**

- Results follow typing after 150 ms. An empty field shows no results.
- The query is literal text with smart case: all lower case matches any case, a capital makes the search case-sensitive.
- Toggles, shown beside the title and marked while on:

| Toggle | Key | Default |
| --- | --- | --- |
| Match case | Alt C | off (smart case) |
| Whole word | Alt W | off |
| Regular expression | Alt R | off |
| Hidden files | Alt H | on |
| Ignored files | Alt I | off |

- `.git` is never searched. Binary files and files over 10 MB (which the editor does not open) are skipped. Links are not followed.
- The search reads the disk, so unsaved editor text is not found.
- At most 2,000 matching lines. The counter then reads `2000+`.
- An invalid regular expression shows ripgrep's message in place of the results.
- A new query cancels the search before it. Old results stay on screen until the new ones arrive.

**Results**

- One row per matching line, sorted by path and line: file icon, path with its middle folders cut to `…` when long, `:line:column` of the first match, then the line's text in the mono font with its matches highlighted. A row never wraps.
- A long line is cut to an excerpt around the first match.
- The first row is selected after each new result. The selected row is tinted with `selection` and kept in view.
- No matches shows "No matches".
- The list is virtualized.

**Preview**

- The selected match's file in a read-only Monaco editor with the app theme and the editor's font and tab settings, absolute line numbers, no minimap, no wrapping, no vim.
- Every match of that file in the results is highlighted, the selected line more strongly. The selected line is scrolled to the centre each time the selection changes.
- A file that is gone, binary or too large says so.
- The preview shows the file name as its title.

**Keys while it is open**

| Key | Does |
| --- | --- |
| Arrow down, Ctrl J, Ctrl N | next match, wrapping |
| Arrow up, Ctrl K, Ctrl P | previous match, wrapping |
| Enter | close, open the file in a kept editor tab with the match selected, focus the editor |
| Ctrl D, Ctrl U | scroll the preview half a page down, up |
| Alt C, W, R, H, I | toggles |
| Escape | close |

Enter or a double click opens a row. A single click selects it.

**Memory**

The query, the toggles and the selected match are kept per worktree in plugin storage. Reopening shows them with the query selected, so typing replaces it, runs the search again, and selects the same path and line if it is still there.

## Design

### Where it lives

The popup is part of the **editor plugin**. That plugin owns Monaco, its theme and its settings. A separate search plugin would need a second Monaco bundle or plugin services, which do not exist yet.

Plugins can only contribute panels today, so this needs a new contribution point: **overlays**. Core (in the app and the plugin host) provides overlays and text search; the editor plugin draws the popup.

### Overlay contribution point

Manifest (`packages/contracts/plugin-manifest.ts`):

- `contributes.overlays: [{ id, title }]`, ids following the same rule as panel ids. Overlays need a `ui` module.
- A command may name `overlay` in place of `panel`, never both. It runs in that overlay's UI. `reveal` works as for panels: the command opens the overlay first, and can run whenever a worktree's grid is on screen. `global` works on its bindings as for panel commands.

UI module (`packages/plugin-api/ui.ts`):

- `PluginUi.overlays: Record<string, Component<OverlayProps>>`. `panels` and `overlays` are each optional in a module; the loader checks that every contributed id is exported.
- Split `PanelContext`: a `ViewContext` with what both need (`worktree`, `backend`, `commands`, `openDocument`, `settings`), `PanelContext` adding the panel-only members, and `OverlayContext` adding `close()`.
- An overlay is mounted when opened and destroyed when closed. Everything registered through its context is disposed then.

App (`apps/web`):

- One overlay at a time. The host draws the backdrop and frame, wraps the component in an error boundary, returns focus on close, and closes the overlay when the open worktree changes or settings open.
- An open overlay owns the keyboard, as the palette does (`docs/decisions/0041-keybinding-scope.md`): only its own commands and the app's `overlay.close` have keys, whatever else is bound, and every other key types. So the palette cannot open over it. This generalizes the `inPalette` filter in `apps/web/lib/commands/commands.svelte.ts` to "the top layer"; do not add a second boolean beside it.
- `overlay.close` is the app's command on Escape, so a popup that failed to load or threw can still be closed.
- A binding of an overlay command applies only while that overlay is open, unless it is `global` (`packages/commands/lib/keymap.ts`).

### Text search in core

Plugin API (`packages/plugin-api/index.ts`), with schemas in a new `contracts` entry point `text-search.ts` and requests in `pluginCoreProtocol`:

```ts
search: {
	text(worktree: string, query: TextQuery): Promise<TextSearchResult>;
};

type TextQuery = {
	text: string;
	matchCase: boolean; // false: smart case
	wholeWord: boolean;
	regex: boolean;
	hidden: boolean;
	ignored: boolean;
};

type TextSearchResult =
	| { kind: "matches"; matches: TextMatch[]; truncated: boolean }
	| { kind: "invalid"; message: string }
	| { kind: "superseded" };

type TextMatch = {
	path: string; // relative to the worktree, with /
	line: number; // from 1
	column: number; // of the first match, from 1, in UTF-16 units
	length: number; // of the first match, in UTF-16 units
	excerpt: string;
	highlights: { start: number; end: number }[]; // offsets in excerpt, UTF-16
	ranges: { start: number; end: number }[]; // offsets in the whole line, UTF-16
};
```

- `excerpt` and `highlights` draw the row; `ranges` draw the preview.
- Core keeps one running search per plugin and worktree. A newer one kills the older, which answers `superseded`. The host passes the plugin id, as it does for storage.
- Core reads ripgrep's output as it arrives, kills the process at 2,000 lines (`truncated`), and gives up after 10 seconds with an error.
- Arguments: `--json`, `--no-config` (the user's `RIPGREP_CONFIG_PATH` must not change results), `--smart-case` or `--case-sensitive`, `--word-regexp`, `--fixed-strings` unless regex, `--hidden`, `--no-ignore`, `--glob=!.git`, `--max-filesize=10M`, then `-e <text>` and the path `.`, run with the worktree as the working folder. The query is only ever the value of `-e`. No shell.
- Do not pass `--sort`, which makes ripgrep single-threaded; sort the collected matches.
- Exit code 1 means no matches. Exit code 2 with no matches is `invalid` for a bad expression and an error otherwise; with matches (an unreadable file, say) return the matches and log the message.
- A query holding a newline is refused: no multiline search.
- `--json` gives byte offsets and, for a path or line that is not UTF-8, base64 `bytes` in place of `text`. Convert offsets to UTF-16 units; skip entries that are not UTF-8.

### ripgrep binary

Bundle it through `@vscode/ripgrep` (MIT), so search needs nothing on the PATH and the version is known. Checked in the registry for 1.18.0: platform binaries are `optionalDependencies`, the module is ESM with `lib/index.js` as its entry, and `@vscode/ripgrep-linux-x64` is about 5.7 MB unpacked.

Unverified, to check in task 2 before building on it (read the package first):

- how the module exports the binary's path, and that installing runs no download script;
- which ripgrep version it ships, and that it accepts the arguments above;
- that the binary runs on glibc 2.35 (`docs/spec/12-stack-packaging.md`);
- that it resolves from the bundled core. Expect to add it to `external` for the core bundle in `apps/desktop/scripts/bundle.ts` and to `apps/desktop`'s dependencies, as for `node-pty`.

If any check fails, stop and ask the user; do not fall back to a `rg` on the PATH on your own.

### Opening at the match

`OpenDocument.line` becomes `at?: { line: number; column?: number; length?: number }`. Replace `line` everywhere it is passed or read (grep for `openDocument` and `OpenDocument` in `apps`, `packages` and `plugins`). The editor selects the range and centres it. A Markdown file in read view switches to editing, as it does for a line today.

### Editor plugin

| File (new unless noted) | Holds |
| --- | --- |
| `plugin.json` (edit) | overlay `editor.search`; its commands and keys; `editor.search` with `reveal` and a `global` Ctrl Shift S |
| `protocol.ts` (edit) | requests `search`, `restoreSearch`, `saveSearch` |
| `main.ts` (edit) | serves them from `search.text` and `storage` |
| `ui.ts` (edit) | exports the overlay |
| `lib/SearchOverlay.svelte`, `SearchResults.svelte`, `SearchRow.svelte` | markup |
| `lib/search.svelte.ts` | query, toggles, debounce, selection, stale answers, storage |
| `lib/search-preview.svelte.ts` | the preview editor, its models and decorations |
| `lib/search-rows.ts` | pure: path shortening, splitting an excerpt into highlighted parts, finding the stored selection |

- Reuse `createEditor`, `createModel` and `editorOptions`. The preview loads files with the existing `read` request, ignores an answer for a match that is no longer selected, and disposes its models and editor when the popup closes.
- Use `virtua`'s `VList` for the results, in the version `plugins/chat` uses.
- If a primitive the popup needs, such as a toggle button, is not in `packages/ui`, extend an existing one or add it there.
- Ctrl Shift S joins the default of `keyboard.terminalAppKeys` (`packages/contracts/settings.ts`).

## Tasks

Four pull requests. Tasks 1, 2 and 3 do not depend on each other. Task 4 needs all three.

### 1. Overlay contribution point

1. Refactor commit: split `ViewContext` out of `PanelContext` and `createPanelContext`; turn the `inPalette` filter into a layer filter. No behaviour change.
2. Manifest schema, `plugin-api`, keymap rule, overlay host, `overlay.close`.
3. Docs: the contribution point and API in `docs/spec/03-plugins.md`; the keyboard rule in `docs/spec/01-ui-layout-theming.md`; plugin entry modules in `docs/rules/plugins.md`; a new decision file in `docs/decisions/` (next free number) for the overlay point and its keyboard ownership; "overlay" in `docs/glossary.md`.

Tests: manifest schema accepts and rejects (unknown overlay, both `panel` and `overlay`, `global` on a backend command); keymap resolution for open, closed and global.

Done when a manifest with an overlay validates, opens by key, closes by Escape and returns focus. No built-in plugin uses it until task 4, so try it with a temporary change to `plugins/hello` and do not commit that.

### 2. Text search in core

1. Check the binary (see above) and add the dependency.
2. `contracts` schemas, `packages/core/lib/search/` behind a new entry point `@yaa/core/search`, the plugin API server, `packages/plugin-host/lib/worktree-api.ts`, `plugin-api`.
3. Check that a slow plugin API request does not hold up the next one, or superseding cannot work.
4. Docs: Worktrees or a new Search bullet under API surface in `docs/spec/03-plugins.md`; native and bundled binaries, and the M6 packaging need (the binary outside the asar archive), in `docs/spec/12-stack-packaging.md`; a decision file for bundling ripgrep.

Tests: pure ones for arguments, parsing, byte to UTF-16 offsets (accented letters, emoji, several matches on a line) and excerpts; contract tests; a few against the real binary in a temporary folder (ignored and hidden files, `.git`, a query starting with `-`, a bad expression, the cap).

### 3. Open at a range

Change `OpenDocument` as above in `plugin-api`, the editor and every caller. Update `docs/spec/07-editor-files-terminal.md` if it describes opening at a line. Test the pure part if there is one.

### 4. The search popup

1. Build the editor plugin parts above.
2. Docs: replace the text search bullet in `docs/spec/11-platform-services.md` with the Behaviour section of this file (or move it to `docs/spec/07-editor-files-terminal.md` and link it); add the popup to `docs/design/ui.md`; change step 8 of `docs/plan.md` from a results panel to a popup and drop its bundling question; delete this file.
3. Add a smoke step to `apps/desktop/scripts/smoke.ts`: open with Ctrl Shift S from the terminal, type, see a row and the highlighted preview, press Enter, see the match selected in the editor. Update the script's opening comment.

Tests: `search-rows.ts`.

Done when, in the running app:

- every row of the key table works, with focus never leaving the field;
- Ctrl J, Ctrl K, Ctrl P and Ctrl D act on the popup and not on the app or the editor behind it;
- a screenshot at 1280x1024 matches the layout above;
- typing right after Ctrl Shift S on a fresh start lands in the field. The editor's UI module may still be loading then: if keys get lost, report how long the gap is in the pull request;
- searching this repository while holding a key down leaves one `rg` process at most.

## Every task

- `pnpm run check` passes; the pre-push gate passes before pushing.
- Svelte files go through the `svelte-code-writer` autofixer.
- The summary says what was unsure and which refactors were made.

## Not in this step

Replace across files, include and exclude globs, syntax colours in result rows (the preview has them), multiline search, pre-filling the query from the editor selection, next and previous match keys outside the popup, and search across chats, annotations and runs (Later). Ask the user before adding any of these.
