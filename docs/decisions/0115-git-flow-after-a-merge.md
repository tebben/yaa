# 0115 The git flow: two panels, no merge popup, deleting after a merge

Status: decided, 2026-12-08.

Context: the way from changes to a merged branch felt scattered. The user can commit, push, publish, create, merge and finish from the git and pull request panels, the agent can do any of it in a chat, and after a merge a card popped up ("#12 was merged") that the user found of no use. The user decided how this should go.

Decision:
- **The git and pull request panels stay separate.** The git panel works without a host's connector, and the pull request panel needs room for checks. Both show the same next step for the branch.
- **No popup after a merge.** Core still marks the worktree done; it shows Ready to finish, and the pull request panel's button becomes Archive or delete worktree.
- **After a merge, deleting is suggested:** the folder, the local branch and its branch on the remote, once core has checked that the branch's commits are in the merged request (`0037-settled-worktrees.md`).
- **No "ask the agent" button** in either panel. The user asks in the chat; workflows (`10-workflows.md`) will chain such steps later.
- **Generating a request follows what is typed,** as the commit box does (`0098-typed-text-instructs-the-commit-message.md`): the generate button sits in the description box, and the typed title and description go along as instructions or a draft.

Consequences: the `connectors.requestMerged` event and the app's finish card are gone. The delete check needs the merged request's head to tell a squash-merged branch from unsaved work.
