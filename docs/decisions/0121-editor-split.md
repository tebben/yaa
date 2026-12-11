# 0121 Editor split

Status: decided, 2026-12-11. Asked for by the user with the CodeMirror editor (`0030-editor-codemirror.md`).

Context: the editor panel showed one file at a time. Comparing two files, or reading one while writing another, meant switching tabs.

Decision:
- **One more editor beside the tabs' one.** It shows the file of an open tab and stays while the tabs change. The tabs own the files, so closing the last tab of the split's file closes the split, and the question about unsaved text stays with the tab.
- **Text only.** The split is a second view of the file's text, with highlighting, vim keys and annotations. Read views, images and diffs show on the tabs' side, so a Markdown file can be read on the left and written on the right.
- **Equal halves,** with no handle to resize them yet.
- The actions for the tabs' file (read view, table of contents, split) sit at the end of the tab strip. The Markdown ribbon, a row of its own under the header, is gone, and `Ribbon` left `@yaa/ui`.

Rejected: two tab groups, each with its own tabs, read views and diffs. The panel's controller is built around one file on screen, and making every view of it a pair is a larger change than the use needs now; the split can grow into it. Also rejected: opening the editor panel twice in the dock, which would give two sets of tabs to keep apart for every command that opens a file.

Consequences: commands that act on "the file on screen" mean the tabs' file, except saving, which follows focus. The split commands have no default keys.
