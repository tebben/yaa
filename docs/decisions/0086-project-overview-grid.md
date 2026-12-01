# 0086 The project overview is a grid of project panels

Status: decided, 2026-12-01.

Context: the spec planned the M4 overview as a fixed page: a worktree list with cost, and issue-tracker stats with an issue list. The user wants a dashboard to arrange as the worktree grid is arranged: worktrees and settled ones with their usage, open pull requests with CI, repository figures, the git graph of all branches, usage totals per agent and model, and the chosen tracker's panel.

Decision:
- The overview is a dock grid, with the panel picker, holding project panels: panels that know their project and no worktree. Panels already declare an app, project or worktree scope (`docs/spec/03-plugins.md`); M4 builds the project scope.
- One layout per project, saved in the database. Views stay a worktree feature (`0069-views.md`); the overview gets them only if one layout turns out too few.
- A project panel reads its project's worktrees with their state and usage, and opens a worktree. Git reads go to the main checkout.
- A new overview starts with Worktrees, Usage and the Git graph; choosing a tracker adds its panel.

Consequences: the plugin API gains the project panel context. The git plugin's graph works in both scopes. The connector choices are edited from the overview's header.
