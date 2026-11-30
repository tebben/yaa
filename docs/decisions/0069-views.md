# 0069 Views: several named grids per project

Status: decided, 2026-11-30. Supersedes `0047-panel-bar-in-the-header.md`, and in `0054-leader-menu.md` the panel toggle keys and the V group.

Context: one grid cannot hold the panels that M4 and M5 add (pull requests, CI runs, issues, workflow runs) beside the editor, chat and terminal. A panel that needs room had only full screen or a popup.

Decision:
- **Views.** A project has an ordered list of named views, each its own grid. All its worktrees share the names, order and layouts; each worktree remembers which view it shows. A new project has one view, Code. Rejected: layouts per worktree, which mean arranging every view again in each worktree, and global, project and worktree layers, which are hard to predict.
- **One panel of a kind per view.** The same kind in several views is one panel of the worktree, shown where the view puts it, so its state is the same everywhere (`0070-panels-across-views.md`).
- **Opening a panel** uses the view on screen if it has it, else the first view that does, else splits it into the view on screen. A key goes back.
- **Tabs stay.** Panels can still be dropped on one another. A group panel with a grid of its own was rejected: a second level of focus, sizes and saved layout for what views already do.
- **Header.** The views replace the panel bar at the header's end: numbers, flush right, with names by the `appearance.viewNames` setting (numbers only by default). The new view button shows while the views are pointed at or have focus.
- **Adding panels** is by splitting a panel and picking from a flat list grouped by plugin. An empty view offers the list and presets. The header has no add button.
- **Keys.** Alt 1 to 9 show a view and Alt 0 the one before. Leader V lists the project's views and manages them; leader L has the layout commands. A panel's sequences go to it instead of toggling it.
- Installing a plugin adds no view.

Consequences: layouts are stored per project, and each project's newest worktree layout becomes its Code view. Changing a view changes it for every worktree. The plugin manifest's `toggleKeys` become keys that go to the panel.
