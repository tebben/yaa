<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Git panel, diffs and annotations

Lands in: M3.

The git panel is a built-in plugin that uses the `git` CLI through the core's git service.

**Changes**

- Lists changed files for the worktree as a flat list or a tree, grouped into staged and unstaged, with per-file and per-folder stage, unstage and discard.
- The two groups are sections with a heading, a count and a fold. The staged one shows only while something is staged. A heading's buttons stage all and discard all unstaged changes, or unstage all; the top heading also switches between list and tree.
- A row is one line: file icon, name, in a list the folder after it, and the status letter in its state's colour. Names too long for the panel are cut off, never wrapped. In a tree, folders come first, fold, and share a row with a folder that is all they hold. A row's discard and stage buttons show while it is hovered or focused, as a heading's buttons do.
- Discard affects only the selected staged or unstaged changes and asks for confirmation. If the staged changes cannot be removed without disturbing unstaged edits, discard fails without changing them. An unstaged diff's worktree side is editable.
- Keys, while the git panel is focused: the list keys move between the changes, Enter opens one, S stages or unstages the selected file or folder, D discards it after asking, A stages all, T switches between list and tree, Ctrl G generates the commit message, and Ctrl Enter commits.
- Clicking a file opens its diff as a tab in the editor area (Monaco diff editor). A single click opens a reusable preview tab, and a second click or an edit pins it.

**Annotations**

Annotations turn review into a loop with the agent. Core stores them and knows each worktree's active chat; the editor draws them (`docs/decisions/0050-core-owns-annotations.md`).

1. In a diff or a normal editor tab, select lines and add a comment from the gutter or a key. It appears as an inline widget.
   - The `+` the gutter shows at the line under the pointer annotates that line, or the selected lines when it is one of them. Ctrl Shift A, or Space, R, A, annotates the selection, or the cursor's line, on the side of a diff that has focus, else the new side.
   - The comment is written in a box under the code, naming the file, lines and side: Ctrl Enter or its button adds it, Escape or Cancel drops it. As in any text field, the first Escape leaves the text and the next one closes the box.
   - Annotated lines are tinted and marked in the gutter, with the state and comment under the last of them. Resolved ones are not drawn, and a stale one shows where it was, marked stale. In a diff the narrow, inline view shows only the new side's (`docs/decisions/0071-annotations.md`).
2. Each annotation stores the file, line range, side (old or new), a snippet of the surrounding code, the text, and a state (open, sent, resolved). The old side also names where its text is, HEAD or the index (`docs/decisions/0071-annotations.md`).
3. A review panel lists all annotations for the worktree. A key sends the open ones, stale ones included and marked so, to the active chat as one structured message: file and lines, the snippet, and the comment. They become sent once the chat takes it; without a chat, or while its turn runs, nothing is sent and the panel says why.
   - It is a built-in plugin of its own. A row has the file name, line and side, the state, and the comment, ordered by file and line. Clicking one shows its lines: the file for the new side, the diff the old side is in. A click previews, Enter moves into the editor and a double click keeps the tab. A row's buttons edit, resolve or reopen, and delete, which asks first. The button at the foot sends the open ones.
   - Keys, while the panel is focused: the list keys move between the annotations, Enter opens one, S sends the open ones, E edits, R resolves or reopens and D deletes after asking. While editing, Ctrl Enter saves and Escape cancels.
4. When the agent edits the file, annotations are re-anchored by matching the stored snippet. When that fails, the annotation is marked stale instead of silently moving, and found again if its lines come back. Core does this while a panel that shows annotations is open, and whenever it reads or sends them.

**Commit**

- A message box with a generate button and the commit button, at the foot of the panel while the changes scroll above them. Generate (Ctrl G while the panel is focused) has a model write the message from the staged changes, or from all changes when nothing is staged, without staging them. What is typed goes along as a hint and is replaced by the result. The box is read-only meanwhile, and a failure shows above it. Model, prompt and what is sent are in `05-agents-chat.md`.
- Pushing and creating a pull request live in the PR/MR plugin, not here.

The changes tree is part of the first version; a commit graph view is a later plugin.

## Pull and merge requests

Lands in: M4. Review comments as annotations: M4.

A PR/MR plugin, built on the source-control connector (GitHub and GitLab), covers the path from a finished worktree to a merged change.

- **Create:** from the current worktree branch, with the target branch defaulting from project settings. Title and description are prefilled from the commits and can be generated by a model. The result opens in the browser or in the app.
- **Status:** a panel and a footer chip show the request state (draft, open, merged, closed), review state and mergeability, and the CI/CD checks with per-job status and links. The connector polls while the panel or chip is visible, with backoff; there are no webhooks for a local app.
- **Merge:** enabled when the connector reports it is allowed, using the project's merge method, with a confirmation step. After a merge the app offers to finish the worktree (remove it and delete the branch).
- **Surfacing:** the PR state also appears as a badge on the worktree in the left menu and as a column in the project overview.

GitHub and GitLab implement the same interface, so this plugin has no host-specific code.

**Review comments:** reviewer comments on a pull request are pulled in through the connector and shown as annotations in the diff, marked as coming from the reviewer, so they can be sent to the agent the same way as your own.
