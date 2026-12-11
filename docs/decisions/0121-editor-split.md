# 0121 Editor split

Status: decided, 2026-12-11. Asked for by the user with the CodeMirror editor (`0030-editor-codemirror.md`).

Context: the editor panel showed one file at a time. Comparing two files, or reading one while writing another, meant switching tabs.

Decision:
- **Two groups of tabs in one panel.** Each group is the whole of what the panel was: tabs, the file on screen, read views, diffs, the merge view and annotations (`editor-panel.svelte.ts`). The panel makes one or two of them (`editor-groups.svelte.ts`) and draws each group's tabs in the header over its half.
- **The groups share the files' texts.** A file open in both is one text with one unsaved state, and it is let go of when no group shows it. Unsaved text is restored once, before either group shows a file.
- **Commands go to the group that last had focus.** Each group sees the panel through a context of its own: its commands are registered with the panel once and run in that group, its storage keys have a prefix, and files other panels open go to it. A context menu makes its group the one with focus.
- **Closing the split moves the second group's tabs to the first,** so no file with unsaved text is let go of without the question a tab asks. A group whose last tab closes also closes the split.
- Split right, and on the second group Close the split, sit at the end of a group's tab strip. What belongs to the file on screen stays with the file: a Markdown file's choice between editing and reading is a rail over it, not in the tab strip, which the user turned down.

Rejected: one extra editor beside the tabs that shows the text of one of their files, built first. It had no tabs of its own, no read view or diff, a header that did not line up with the tabs, and no way to resize, and the user turned it down. Also rejected: opening the editor panel twice in the dock, which leaves every panel that opens a file to choose between two editors.

Consequences: at most two groups, side by side. The split commands have no default keys. A command registered by only one group runs there even when the other has focus.
