## Git panel, diffs and annotations

Lands in: M3. Branch changes, the `base` side, authors, threads and file or change anchors: M5 (`docs/decisions/0092-reviews-with-an-agent.md`).

The git panel is a built-in plugin that uses the `git` CLI through the core's git service.

### Changes

- Lists changed files for the worktree as a flat list by default or as a tree, grouped into staged and unstaged, with per-file and per-folder stage, unstage and discard.
- The two groups are sections titled `Staged changes` (shown only while something is staged) and `Changes`, each with a sentence-case heading, a count and a fold. Section headings stack as the list scrolls, and rows sit indented under vertical guide lines from their section and expanded folders. A heading's buttons stage all and discard all unstaged changes, or unstage all; the top heading also switches between list and tree.
- A row is one line: file icon, name, in a list the folder after it, and the status letter in its state's colour. Names too long for the panel are cut off, never wrapped. In a tree, folders come first, fold, and share a row with a folder that is all they hold. A row's discard and stage buttons show while it is hovered or focused, as a heading's buttons do.
- Discard affects only the selected staged or unstaged changes and asks for confirmation. If the staged changes cannot be removed without disturbing unstaged edits, discard fails without changing them. An unstaged diff's worktree side is editable. For a deleted file it is empty, whether the file went before or while the diff was open, and saving writes the file again; the diff shows once that side can take typing.
- Keys, while the git panel is focused: the list keys move between the changes, Enter opens one, S stages or unstages the selected file or folder, D discards it after asking, Y copies its path in the worktree and Shift Y its full path, A stages all, Q asks the review's agent about the selected file (`14-review.md`), T switches between list and tree, Ctrl G generates the commit message, and Ctrl Enter commits.
- Clicking a file opens its diff as a tab in the editor area (Monaco diff editor). A single click opens a reusable preview tab, and a second click or an edit pins it.
- **Branch changes:** a folded section under the uncommitted ones lists what the branch changed since its base, committed or not, new files git does not track yet included (their lines are not counted), the merge-base with its target (`14-review.md`), with lines added and removed per file and a count of open annotations. A file opens as a diff from the base to the worktree. B folds and unfolds it. Stage and discard do not apply there.

**Remotes and branches** (`docs/decisions/0072-sync-conflicts-and-the-commit-graph.md`)

- The panel's header, in place of its title, names the branch (falling back to compact `Git` in narrow headers before crushing the branch beside Sync or Publish, keeping the full branch and upstream in the tooltip), and its upstream only when that has another name (the tooltip always does), shows how far it is ahead and behind, leaving out a zero, and has a fetch button (F) that shows with the header's other buttons, where the panel has room for it. Fetch runs by itself every three minutes while a git panel is on screen, unless `git.autofetch` is off.
- With nothing to commit, the button at the foot syncs instead: Publish branch without an upstream, Push, Pull (fast-forward), or, when both sides have new commits, Pull with rebase and then push. When the upstream's extra commits were on the branch before, as after a rebase, it offers Force push, which asks first, is refused if the remote moved since the last fetch, and never targets the default branch. With changes to commit, a button in the header does the same. P runs it.
- While the branch lacks commits of the default branch, a line says how many and its Update menu merges them in or rebases onto them. The default branch is the local one or the remote's, whichever holds the other, else the remote's. On its own the default (U) merges into a branch that has an upstream and rebases one that does not; `git.updateMethod` fixes it. The menu and the palette also merge, or rebase onto, any other branch.
- While core fetches or pushes, the panel shows the end of git's and its hooks' output, with Cancel (Escape). A failure shows what git said and offers a terminal, since git run by yaa cannot ask for a password or passphrase.
- Pull, update, stash and applying a stash are refused while an agent is in a turn in the worktree.

### Conflicts

- While git is stopped in a rebase, merge, cherry-pick or revert, started here or elsewhere, a banner names it, with the commit being applied and a rebase's step, and has Continue (C), Skip (not for a merge) and Abort, which asks first. Continue waits until no file is conflicted. The commit box is hidden meanwhile, and the footer says what git is doing and how many files are conflicted.
- Conflicted files are listed apart, each with how it clashes, naming the sides by branch. A click opens it in the editor's merge view (`07-editor-files-terminal.md`); M marks it resolved, refused while it holds conflict markers.
- Resolve with agent (R, for one file or all) sends the operation, the commit, the files and the sides' names to the active chat, asking the agent not to stage, commit, continue or abort. The user reviews and marks the files resolved.

### Stash

- A button on the unstaged heading (Z) stashes the staged, unstaged and untracked changes, named by the typed commit message if there is one.
- A folded Stashes section lists the stashes made on this branch, or on every branch: the repository's worktrees share one list. It shows only while it has a stash to list; a palette command switches between this branch and every branch, and unfolds it on every branch. A stash unfolds to its files, which open as diffs, and can be applied, popped, or dropped after asking. One that applies with conflicts is kept.

### Commit graph

A second panel of the git plugin, Git graph.

- Commits in date order, children first, each with its lines to its parents. This branch shows the checked out branch, its upstream and the default branch; All branches (B) shows every branch and tag. The choice is kept per worktree. 200 commits load, and a button loads more. A row for the uncommitted changes leads to HEAD.
- Local and remote differ by shape and icon, not colour alone: a commit on no remote is a ring with an up arrow, one on no local branch a dashed ring with dashed lines, a down arrow and muted text, one on both is filled, and the checked out commit is a double ring. In a repository without remotes every commit is filled. Branches carry a laptop or cloud icon. The top line says when the remotes were last fetched, and fetches (F); a legend explains the nodes.
- A row has the subject, its branches and tags, the author, the age and the short hash. As the panel narrows the hash, the author and then the age go, and branches show as icons alone; lanes beyond a quarter of the width share the last one. The panel never scrolls sideways.
- A click or Enter unfolds one commit: its message and files with lines added and removed, against the first parent. A file opens as a read-only diff. The uncommitted row unfolds to the changes.
- Resting the pointer on a row, or I, shows a card: the message, author, committer when another, date and age, change totals, branches and tags, parents, whether it is pushed, a button that copies the hash (Y), and for a pushed commit on GitHub, GitLab or Bitbucket a link to its page (O). Escape closes it.
- In the project overview it is a project panel that reads the main checkout, starts on All branches and keeps its branch scope per project (M4, `02-worktrees.md`).
- The graph changes nothing: checkout, reset, cherry-pick and branch actions are not part of it.

### Annotations

Annotations turn review into a loop with the agent. Core stores them and knows each worktree's active chat; the editor draws them (`docs/decisions/0050-core-owns-annotations.md`).

1. In a diff or a normal editor tab, select lines and add a comment from the gutter or a key. It appears as an inline widget.
   - The `+` the gutter shows at the line under the pointer annotates that line, or the selected lines when it is one of them. Ctrl Shift A, or Space, R, A, annotates the selection, or the cursor's line, on the side of a diff that has focus, else the new side.
   - The comment is written in a box under the code, naming the file, lines and side: Ctrl Enter or its button adds it, Escape or Cancel drops it; either gives focus back to the code, unless the user moved it elsewhere while the comment was being saved. As in any text field, the first Escape leaves the text and the next one closes the box.
   - Annotated lines are tinted and marked in the gutter, with the state and comment under the last of them. Resolved ones are not drawn, and a stale one shows where it was, marked stale. In a diff the narrow, inline view shows only the new side's (`docs/decisions/0071-annotations.md`).
2. Each annotation stores the file, line range, side (old or new), a snippet of the surrounding code, the text, and a state (open, sent, resolved). The old side also names where its text is, HEAD or the index (`docs/decisions/0071-annotations.md`), or, in a review, the base commit.
   - In M5 (`14-review.md`): an author (you, an agent with its provider, or a reviewer on the host), a thread of replies under the comment, and an anchor that is lines, a whole file or the whole change. A finding, an agent's annotation in a review, adds an axis, a weight, a title, a suggested change and the dismissed state.
3. The review panel (`14-review.md`) lists all annotations for the worktree. Without a review, a key sends the open ones, stale ones included and marked so, to the active chat as one structured message: file and lines, the snippet, and the comment. They become sent once the chat takes it; without a chat, or while its turn runs, nothing is sent and the panel says why. With a review they go to its chat, queued while its turn runs.
   - It is a built-in plugin of its own; its rows, cards and keys are in `14-review.md`, which replaced the M3 list.
4. When the agent edits the file, annotations are re-anchored by matching the stored snippet. When that fails, the annotation is marked stale instead of silently moving, and found again if its lines come back. Core does this while a panel that shows annotations is open, and whenever it reads or sends them.

### Commit

- A message box, with a generate button as an icon inside it, over the commit button, at the foot of the panel while the changes scroll above them. Generate (Ctrl G while the panel is focused) has a model write the message from the staged changes, or from all changes when nothing is staged, without staging them. What is typed goes along, to be followed as instructions or built on as a draft, and is replaced by the result (`docs/decisions/0098-typed-text-instructs-the-commit-message.md`). The box is read-only meanwhile, and a failure shows above it. Model, prompt and what is sent are in `05-agents-chat.md`.
- Creating a pull or merge request lives in the pull requests plugin, not here.

## Pull and merge requests

Lands in: M4. Review comments as annotations: M5 (`14-review.md`).

A pull requests plugin, built on the source-control connector of the project's remote (`04-connectors.md`), covers the path from a finished worktree to a merged change. GitHub and GitLab implement the same interface, so the plugin has no host-specific code. In code and docs both are a **change request**; the UI uses the host's own words: pull request and PR on GitHub, merge request and MR on GitLab (`docs/decisions/0084-connectors-and-issue-trackers.md`).

- **Create:** in the worktree's panel while its branch has none: title, description, target branch (the project's, else the default branch) and draft. Title and description are prefilled from the commits (a single commit's subject, or the branch's name over the subjects as a list); a generate button, an icon inside the description box as in the commit box, has a model write both from the commits and the diff against the target, with the worktree's issue when it has one (`05-agents-chat.md`). Once the title or description was typed or generated, they go along, to be followed as instructions or built on as a draft, and are replaced by the result (`docs/decisions/0115-git-flow-after-a-merge.md`). A worktree started from an issue on GitHub or GitLab adds `Closes #12` to the description, prefilled or generated, so the host links them; one started from a Jira ticket puts the key in front of the title (`PROJ-123: Fix the tiles`) unless it starts with it. A branch that is unpublished, or has commits not pushed, is pushed first, and the panel says so. While that push runs the panel shows the end of git's and its hooks' output, with Cancel; a failure, a hook's included, shows what git said line by line and offers a terminal, as the git panel does, and the form keeps what was typed for another try. Ctrl G generates and Ctrl Enter creates.
- **Status:** the panel shows the request's number, title, state (draft, open, merged, closed), review state and mergeability, and the CI/CD checks with per-job status, duration and links. A footer chip shows the state and the checks' summary. They read the connector's cache, polled while they are on screen (`04-connectors.md`).
- **Fix with agent:** a failed job has a button that sends the job's name, the commit and the end of its log, cut to 20,000 characters, to the active chat, asking the agent to find the cause and fix it, as resolving a conflict with the agent does. Nothing is sent while the chat's turn runs, and the panel says why.
- **Actions:** open in the browser, copy the link, mark ready, and merge: enabled when the connector reports it is allowed, using the project's merge method, with a confirmation step. A merge sets the worktree Done (`02-worktrees.md`), and the panel's button becomes Finish worktree.
- **Surfacing:** the request's state also appears as a badge on the worktree in the left menu and in the overview's Worktrees panel. Failing checks show on that badge and the chip only; they are not a source of the worktree's state, which comes from its agents and steps (`02-worktrees.md`).
- **Requests in the overview:** the overview's requests panel lists the project's requests, shown as open, draft or closed (merged ones too) and filtered by text, with author, branch, review and CI state. One with a worktree opens it; any other is checked out into a new worktree on its branch, a fork's included, to review it there. Core fetches the request's head from the host (`pull/12/head` on GitHub, `merge-requests/12/head` on GitLab, which the connector names in `fetchRef`) into a new local branch, which for a fork's request is `pr-<number>`, so it cannot clash with one of ours.
- **Reading a request:** the panel answers three things in words, one line each: the checks, each state with its count, what needs looking at first ("1 failed · 4 passed", "5 passed · 2 skipped"), the review and merging ("Ready", "Blocked", "Waiting for the checks", with the reason under it), then lists the jobs. Failed jobs come first and open by themselves into a card with the end of their log. The words and the pure functions behind them are in `contracts` (`change-requests.ts`), so the panel, the chip, the badges and the overview read a request the same way.
- **Merge method and target branch:** the project's, from its connector config (`mergeMethod`, `targetBranch`), else Merge commit and the default branch. They are edited from the overview's header (`04-connectors.md`); the merge confirmation can pick another method for one merge.
- **Done on merge:** core watches the requests of each project's repository through the polling cache, and when the latest request of a worktree's branch is merged it marks the worktree done, as the user does, once while core runs. Nothing pops up: the worktree shows Ready to finish, and the panel offers Finish worktree (`docs/decisions/0115-git-flow-after-a-merge.md`).
- **Surfacing:** the left menu's badge and the Worktrees panel's request cell read the same cache at background priority, so a request nobody looks at is polled slowly; the footer chip and the panel poll fast while checks run.

**Review comments:** reviewers' comments come in as annotations by their author, replies go back to the host, and the user publishes a review from the review panel (`14-review.md`).
