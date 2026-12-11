# 0120 CodeMirror 6: the spike before replacing Monaco

Status: spike done, 2026-12-11. It led to the replacement, decided in `0030-editor-codemirror.md`; the prototype and its `editor.engine` setting are gone, and this file keeps what the spike found (issue 270).

Context: the editor was Monaco. yaa uses none of its language services but JSON's, and pays for the rest: the largest UI bundle in the app, workers started from blob URLs, its own scrollbars, a patched `monaco-vim` whose state is read without an API (`0031-editor-vim-keys.md`), and friction for keys and for annotations inside the text. The question: can CodeMirror 6 do what the editor needs, and what would it save?

Versions: `@codemirror/state` 6.7.6, `@codemirror/view` 6.44.2, `@codemirror/commands` 6.11.2, `@codemirror/language` 6.13.1, `@codemirror/search` 6.7.3, `@codemirror/merge` 6.13.0, `@replit/codemirror-vim` 6.4.0; Monaco 0.58.0 and `monaco-vim` 0.4.4 beside them. Electron under `xvfb` in a Linux VM, so times are for comparing, not absolute.

## What was built

The `editor.engine` setting (Editor settings, Tabs) chooses Monaco, the default, or CodeMirror 6. With CodeMirror chosen, file tabs and diff tabs show CodeMirror editors; everything else in the panel is unchanged. CodeMirror's code is a chunk of its own that loads when one of its editors first renders, so with Monaco chosen nothing of it loads or runs.

| Requirement | Result |
|---|---|
| File editing | Works. A file keeps its undo history, selection and scroll place while its tab is open. |
| Saving, drafts, disk changes | Work unchanged: the prototype keeps a file's text in the panel's Monaco model and mirrors it both ways, so the dirty dot, `Ctrl S`, `:w`, unsaved drafts, the changed-on-disk notice and reloading are the existing code. |
| `@yaa/syntax` highlighting | Works, from the same line tokenizer Monaco uses. A view plugin keeps the grammar's state at each line's end, reads on from the first edited line, and marks only the lines on screen. Lines above the screen are read in 15 ms slices, so a jump far into a long file shows plain text for a moment. |
| Theming | Works, and simpler: CodeMirror's styles are CSS, so the theme names the app's `--color-*` variables and a changed app theme needs no call. Monaco needs every colour converted to hex and its theme defined again. |
| Vim keys | Work with `@replit/codemirror-vim`, the code `monaco-vim` was ported from: modes, the status line, `:w`, the `]a` and `[a` annotation keys and the escape chord are set up through its typed API. No patch. |
| yaa key precedence | Works through the same `captureKeys` hook: the editor takes a key as text only while vim has a command half typed or is in insert mode, or without vim when the text is editable. The "is vim idle" check reads the same state shape as for `monaco-vim`. |
| Diffs | Work side by side with `@codemirror/merge`: changed lines and text, highlighting and vim on both sides, and the new side editable where it is the worktree's file. |
| Inline annotations | Not built. CodeMirror has what they need (line and widget decorations, gutter markers, block widgets inside the text), which should be less work than Monaco's view zones and glyph margin. |
| Merge view (conflicts) | Not built; a conflicted file keeps Monaco whichever engine is chosen. |

## Measurements

Bundle, minified, from the plugin build's own metafile:

| | Bytes |
|---|---|
| `monaco-editor` | 5 335 654 |
| `monaco-vim` | 101 430 |
| CodeMirror, every package above, vim, search and merge included | 469 787 |
| The CodeMirror chunk as built, with yaa's glue | 478 496 |

What loads with the editor panel today is 5.24 MB of JavaScript and 0.40 MB of CSS, nearly all Monaco. A CodeMirror-only editor would be about a tenth of that.

Load and evaluation of a chunk from a URL the page had not seen, in the running app, five runs each, the modules it imports already loaded:

| Chunk | Size | Milliseconds |
|---|---|---|
| CodeMirror, whole | 478 KB | 33, 29, 28, 26, 28 |
| Monaco, main chunk | 2.84 MB | 114, 129, 113, 120, 106 |
| Monaco, second chunk | 1.20 MB | not measurable: it registers commands, which cannot run twice |

So the first visit to a worktree after a launch, which the smoke test has at 250 to 330 ms against a 100 ms target, would lose more than 100 ms of script evaluation. Not measured: the time to create an editor and draw the first file, and typing latency in long files.

## Gaps of the prototype, all closed by the replacement

- Annotations, the merge view, flash jump, the editor's context menu and Go to file's and Search in files' previews still need Monaco or are absent with CodeMirror chosen.
- Settings without a match yet: minimap, sticky scroll, indent guides, bracket pair colours, cursor style and blinking, smooth caret and scrolling, wrap at a column (wraps at the panel edge), whitespace shown for selection or boundaries. CodeMirror has no minimap; a replacement would be an extension of our own or dropped.
- Auto-closing brackets and comment toggling by language: Monaco's language configurations (`lib/languages.ts`) need a CodeMirror counterpart. The file's grammar is still found through Monaco's language registry.
- Relative line numbers redraw the number gutter on every cursor line change. Fine at the sizes tried; to be measured on long files.
- The merge view is as tall as its text, not the panel, and CodeMirror's search panel has its default look.
- While the text lives in a Monaco model, choosing CodeMirror saves no bundle: Monaco still loads. The saving comes only when documents hold their text without Monaco.

## What the replacement took

1. Documents hold text without Monaco (a CodeMirror `Text` or a string with a version), so saving, drafts and disk sync stop depending on a Monaco model. This is the step that lets Monaco go.
2. Annotations and the merge view on CodeMirror.
3. The remaining uses of Monaco: the two overlay previews, flash jump, the context menu.
4. The settings above: all built but the minimap, which was removed with the user's agreement.
5. Remove Monaco, `monaco-vim`, the blob workers and the `worker-src blob:` allowance in the CSP.

Rejected for the prototype: a second document store for CodeMirror, which would copy saving and disk sync for code that is thrown away if CodeMirror is not chosen.
