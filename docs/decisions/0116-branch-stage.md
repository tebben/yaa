# 0116 The branch stage: one next step, worked out from what is true now

Status: decided, 2026-12-08.

Context: `0115-git-flow-after-a-merge.md` keeps the git and pull request panels apart and has both show the same next step for the branch. Each panel used to work out its own button: the git panel committed or synced, the pull request panel created, merged or finished, and neither knew what the other offered. The user asked what happens after the first step: more commits after a push, or more work after the request was made. The board `docs/design/mockups/BranchStage.png` shows the answer, which the user approved.

Decision:
- **A pure function in contracts gives the stage** (`branchStage` in `@yaa/contracts/branch-stage`): five steps, Commit, Push, Request, Merge and Finish, each done or not for what is there now, and the next step. It reads the repository state, the count of files with uncommitted changes and the branch's request. Nothing is stored, so the stage follows whoever moved the branch, the user or an agent, and goes back when there is new work: changes after the request make Commit the next step again while the request stays ticked.
- **The next step:** finish once merged; otherwise commit while files have changes; pull what the upstream has first; create the request once the branch has commits beyond the default branch, which publishes and pushes; push what the request lacks; then merge.
- **The git panel shows it:** a stage line under its header and one main button, the next step. The pull request panel shows no stage line (issue #367, `0127-fold-and-peek.md`). A step belongs to one panel: committing and syncing to the git panel, creating and merging to the pull request panel. The other panel's button runs a command with `reveal`, which brings the owning panel into view and does the step there: `git.compose` puts focus in the message box, `pull-requests.request.compose` in the title, `pull-requests.request.merge` opens the merge question. The pull request panel pushes and pulls itself, with the same `syncStep`, which moved to contracts for it.
- **The request's step keeps the main button:** in the pull request panel, work that comes first is one line saying what the request lacks, with committing, pushing or pulling as a plain button at its end.
- **No stage where it would mislead:** on the default branch, a detached checkout, while git is in the middle of an operation, or without a source-control connector, the panels offer what they did before.
- **Explanations sit above the message box or the buttons,** so the button never moves.

Rejected: the stage line in both panels, a few pixels apart when stacked, which a laptop screen cannot spare (issue #367); committing or pushing as the pull request panel's main button with the request's step beside it, which drew a second "Stage and commit" button beside the git panel's.

Consequences: `RepoState.base` counts the branch's own commits beyond the default branch (`ahead`), so an empty branch is told from one with work. The git panel reads the branch's request from the same cache entry as the pull request panel, at no extra call. The create form became a route (branch and target), a title and description that read as the request will, its commits and the issue it closes.
