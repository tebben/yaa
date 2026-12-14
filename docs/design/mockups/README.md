# Mockups

Reference only: a guide to mood, density and layout, **not a pixel spec**. Do not copy the markup; build real components from `docs/design/ui.md` and `tokens.json`. Where a mockup and `tokens.json` disagree, the tokens win.

Look at the PNGs. The `.dc.html` files are the sources from the Claude Design canvas; they need its runtime (`support.js`, not in the repo) to render. `canvas.json` is the board layout.

| Board | Image | Source | Shows |
| --- | --- | --- | --- |
| 1 Workspace | `Main.png` | `Main.dc.html` | default grid: project tree, changes, editor with annotation, chat with composer, terminal, rail |
| 2 Project overview | `Overview.png` | `Overview.dc.html` | worktrees and agents needing attention |
| 4 Diff review, palette | `Review.png` | `Review.dc.html` | annotated diff, review panel, command palette |
| 5 Component library | `Components.png` | `Components.dc.html` | buttons, badges, inputs, panels, tabs, tree, composer, icon map, colour tokens |
| 6 Branding | `Brand.png` | `Brand.dc.html`, `Mark.dc.html` | the "y" mark, wordmark, app icon |
| Parts | `Menu.png`, `Rail.png` | `Menu.dc.html`, `Rail.dc.html`, `Icon.dc.html` | left menu, right rail, icon component |

The git, pull request and review boards are plain HTML (`PullRequests` and `PullRequestsAround` were built from, and then the real panels checked against, `docs/design/ui.md`'s Pull requests section) with `git-board.css`, `git-board.js` and, for pull requests, `pr-board.css`, and for reviews also `review-board.css` and `review-icons.js`, not canvas sources. They load the fonts from `node_modules`, so run `pnpm install` first.

| Board | Image | Source | Shows |
| --- | --- | --- | --- |
| Git sync | `GitSync.png` | `GitSync.html` | branch line, rebase offer, push and pull button states, stashes |
| Git conflicts | `GitConflicts.png` | `GitConflicts.html` | rebase banner, conflicted files, the merge view wide and narrow |
| Git graph | `GitGraph.png` | `GitGraph.html` | commit graph at three widths, an unfolded commit, the hover card |
| Pull request | `PullRequests.png` | `PullRequests.html` | create, checks running, a failed check with fix with agent, merge confirm |
| Branch stage | `BranchStage.png` | `BranchStage.html` | the git panel over the pull request panel at four stages: the stage line, the same next-step button in both, work after the request leading, the create form with route, commits and issue, Finish after a merge |
| Pull requests around | `PullRequestsAround.png` | `PullRequestsAround.html` | overview panel wide and narrow, Worktrees panel cell, left-menu badge, footer chip, merged, finish offer, signed out, settings |
| Review with an agent (proposed) | `ReviewAgent.png` | `ReviewAgent.html` | the Review view on someone else's request: one filter button, findings by axis with an unfolded card, the compact card in the diff with a suggested change, the review chat, Publish review at the foot |
| Review panel (proposed) | `ReviewPanel.png` | `ReviewPanel.html` | Review on a request and the start card, your own branch with findings arriving by file and Fix leading, publishing as a checklist, the report in the editor |
| New issue | `NewIssue.png` | `NewIssue.html` | the flow from every entry point; the form as one line, drafted with similar issues and remembered fields, while drafting, and for Jira with its fields; from a selection; issue draft cards in a chat, replaced and folded; after Create and on failure; the project's issue settings. Inline CSS, fonts from `node_modules` |
| Worktree switcher (proposed) | `WorktreeSwitcher.png`, `WorktreeSwitcherFilter.png`, `WorktreeSwitcherFolded.png` | `WorktreeSwitcher.html` | the switcher over the window with waiting worktrees first, the `/` filter, the folded left menu with the rail badge, the header button and the footer count. Interactive: 1 to 9, j and k, Enter, `/`, Esc, Alt W, Ctrl B; `#filter` and `#folded` open those states for export |
| Knowledge section | `Knowledge.png` | `Knowledge.html` | two layouts for search, A (workbench, results beside the document) and B (reading room, one column of evidence; chosen, with the dense cards at the end), facts and the inbox, a space with a document's details, Activity and files dropped on the section. Icons from `knowledge-icons.js` |
| Knowledge spaces (overhaul) | `KnowledgeSpaces.png` | the published proposal, no source here | a space's Overview, Documents with ticked rows, the bulk bar and the preview, search inside a space, following pull requests with a filter and its count, stopping a source, Activity by batch with each file's stages, Settings with who reads it and processing, a new space, and recall cards with numbered citations in a chat |
| Workflows section (proposed) | `Workflows.png` | `Workflows.html` | the Inbox with an Ask on a plan, a run page with its step timeline and loop rounds, the editor with the outline, canvas and settings (W3), the Triggers page (W2). Inline CSS, fonts from `node_modules` |
| Workflows in the project (proposed) | `WorkflowsProject.png` | `WorkflowsProject.html` | the Workflows panel on the overview with a tab per workflow and stage columns, starting a run (workflow, then its inputs with the issue picker), an issue row's context menu, a worktree with the Run panel docked in and the stage in the left menu |
| Settings | `Settings.png` | `Settings.html` | the Settings screen at app scope with the theme cards, at project scope with layer tags and the Details panel, the scope pickers and Set here only. Inline CSS, fonts from `node_modules` |
| Project setup | `ProjectSetup.png` | `ProjectSetup.html` | the overview row and the Issues panel without a tracker, the project page signing in to Jira under the tracker and then picking Jira projects with the count and Show in overview, the overview with tickets and Filters, Jira's setup card, the scope tray per setting, Connectors without scopes and with Used by, and Add project's folder picker and empty list. Inline CSS |

When a board changes, export its PNG again and commit both files together. A canvas board is exported from the canvas; a git board with `chromium --headless --allow-file-access-from-files --hide-scrollbars --window-size=1440,900 --screenshot=<png> file://<html>`.
