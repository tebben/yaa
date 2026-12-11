# 0105 A worktree's usage details open in a modal

Status: decided, 2026-12-06.

Context: the overview's Worktrees panel gains cost, and the user wants each worktree's tokens split by model, cache and reasoning. A row has no room for that. Selecting an open or settled row used to open the worktree.

Decision:
- Clicking a row, or pressing Enter on it, opens a modal with the worktree's details: header (branch, state, change request, issue, first and last activity), figures (cost, total tokens, agent time with its turns, cache hit share, chats, cost per turn), a table by model with every bucket and cost, and a few more facts. Esc closes it. Removed worktrees open it too: it is all there is to see of them.
- **Open** is a button in the modal, for an open or archived worktree. Opening a worktree is no longer one click on the row.
- The modal is a `Modal` building block in `packages/ui`, since a project panel cannot open the app's overlays and none existed. It uses the browser's modal dialog, so it sits above the grid and keeps focus.
- The facts come from the usage store: turns (rows of prompted turns), chats (distinct chats), longest turn and the first start. Chat names and the folder's last commit are not recorded, so the modal shows no chat names. The folder comes from the project's worktree list; a removed one has none.
- **Per turn** figures divide the cost, or the agent time, by the number of turns. Work between turns is in the dividend and not in the count: it is rare and short, and not worth a column of its own.
- **Cache hit** is the cache reads over input, cache reads and cache writes.

Consequences: `docs/spec/02-worktrees.md` and `docs/spec/08-usage-cost.md` describe the modal.
