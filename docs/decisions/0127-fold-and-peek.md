# 0127 Peeks and no folded panels, for a worktree view on a laptop screen

Status: decided, 2026-12-12. Issue #367. Changes `0116-branch-stage.md`. Folding, first decided here and in #359, was taken out again the same day.

Context: on a 1440x900 screen the Code view's left column, with Files, Git, Pull request and the issue stacked, gives each panel too little height to show anything, and the issue panel does not fit. Git and Pull request both drew the Commit, Push, PR, Merge, Finish line and a "Stage and commit" button. The footer counted 37 changes where the git panel counted 42: core's status read collapsed a new folder's files into one entry. An agent reviewed the issue's proposal as a UX designer, on screenshots of the running app at 1440x900, before any code. It agreed with showing the steps once and with folding, and argued against popovers above the footer chips: a changes popover with a commit box would be a third commit form to keep in step with the git panel's message, generation and conflicts. The user settled the chips on a full-screen panel.

Decision:
- **The steps show once,** in the git panel (`0116-branch-stage.md`). The pull request panel's main button is always the request's own step; work that comes first is one line saying what the request lacks, with Commit, Push or Pull as a plain button at its end.
- **Panels do not fold.** A stacked panel keeps the height the user gives it, and a panel with nothing to show says so at that height.
- **Footer chips peek:** the change count, the request's chip and the issue's chip show their panel full screen for a look, whether the view on screen has it or not. Escape, a click beside it or its button puts it back; a panel the view lacked leaves the grid again and is never saved with the view. `FooterItemContext.peekPanel` replaces `showPanel`.
- **Full screen restores the view's sizes:** dockview does not put the grid back exactly after a full screen, which shifted the saved column widths a little each time. The grid now goes back to the view's layout, unless a panel was closed or added meanwhile, and a grid with a group full screen is never saved.
- **The footer and the git panel count the same files:** core's status lists untracked files one by one (`--untracked-files=all`), as the git panel and the status over SSH already did.
- **No panel is narrower than one tab** (`panelMin`), and the pull request panel has one Checks heading, both from the review.

Rejected:
- **Folding stacked panels to their header** with a summary line, by a chevron or the palette, saved with the view, panels folding themselves while they had nothing to show (the issue panel without an issue, the pull request panel with nothing to request, and #359's one-line bar before it), and one panel of a column kept open. In use it was annoying: it was hard to tell which panels were open, a panel folding itself could not be opened, and a column could not have two panels open at once.
- Popovers above the footer chips with a commit box, the request's checks and action, or the issue with Send to chat, which would copy the panels' controls.
- Read-only popovers with a button to open the panel, one more step than the full-screen panel.
- Going to the panel, which on a laptop has no room for it.

The review's other suggestions for laptops wait: the change list before a one-line commit box, and Pull request and Issue as tabs in the default view at 1366 wide.

Consequences: the Code view's left column on a laptop is again as tall as the user sizes its panels; a footer chip is the quick way to see one panel whole. The mockup `BranchStage.png` still draws the stage line in both panels.
