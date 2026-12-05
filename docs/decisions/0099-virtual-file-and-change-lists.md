# 0099 Virtual file and change lists

Status: decided, 2026-12-05. Takes up what `0068-startup-and-streaming.md` left alone.

Context: the files tree and the Git panel rendered a button for every row. With 3,000 rows, `0068` measured 0.3 s to expand a folder and 1.8 s to unfold the Git section. Both lists move keyboard focus by counting the buttons in the DOM, and the Git panel scrolls several sections under sticky headings in one element.

Decision:
- **`VirtualRows` in `@yaa/ui/scroll`** renders a list of rows as `ul` and `li`, only those near the view, with virtua's `Virtualizer` (already used by the chat, the finder and the debug panel). It scrolls with an element the caller passes, which may hold more than the list: each Git section is its own `VirtualRows` in the panel's scroller, and the sticky headings stay. Where the list starts in that element is measured again whenever the element resizes or its content changes, since a section above may grow.
- **Rows stay rendered when focus needs them.** A list keeps its first row and one row the caller names rendered while scrolled away. The files panel names its current row, the Git panel the row focused last. Focusing that row scrolls it into view as before, and a section heading still scrolls its first row into view when it opens. virtua hides a row it has just rendered until a `ResizeObserver` has measured it, after layout, and a hidden row takes no focus; `focusShown` from `@yaa/ui/scroll` focuses a row once it is shown, waiting at most three frames. Staging by key moves a file into a "Staged changes" list that did not exist a moment before, which the smoke test checks.
- **Keys move by the rows' order.** The files panel moves through its rows by index; the Git panel through every open section's rows, in display order, from its controller, which now also decides which sections are shown. A row's button carries `data-path` (and `data-section` in Git); a stash's file is keyed by its commit and path.
- Only the long lists are virtual: files, staged and unstaged changes, and branch changes. Conflicts and stashes stay plain lists.

Measured in the dev app on the desktop of `0022-smoke-test.md`, under Xvfb, 3,000 modified files in the demo project, median of 4:

| | Before | After | Rows in the DOM after |
| --- | --- | --- | --- |
| Unfold Git's Changes section | 1,880 ms | 33 ms | 4 (a short panel) |
| Expand a folder showing 3,000 rows | 300 ms | 34 ms | 28 |

Consequences: a list of rows longer than a screen uses `VirtualRows`. Code that finds a row in such a list asks by its data attribute and makes it the kept row first, never by its position among the buttons.
