# 0072 Sync, conflicts, stash and the commit graph

Status: decided, 2026-11-30.

Context: M3 step 9 is conflicts, rebase and stash. Committed work could not be pushed from yaa, which the spec left to the M4 pull request plugin, and the commit graph was "a later plugin". Both are wanted now.

Decision:
- **Push, pull, publish and fetch are in the git panel**, and the commit graph is a second panel of the git plugin. This supersedes the two spec lines that put them elsewhere. Creating pull requests stays with the M4 plugin.
- **Update from a branch merges or rebases.** On its own it merges into a branch that has an upstream, so no force push follows, and rebases one that does not. The `git.updateMethod` setting fixes it to one, and both are always offered. Rejected: a rebase button alone, which forces a force push on whoever pushed already.
- **Force push** is offered only when the upstream's extra commits were on the branch before, runs with `--force-with-lease --force-if-includes`, asks first, and is never done to the default branch.
- **Core runs git** for all of it. Fetches and pushes of a repository run one at a time apart from its other shared commands, which must not wait for a remote. They get no terminal, so git cannot ask for a password; the panel then offers a terminal. Rejected: running every push in a terminal, which opens one each time.
- **What rewrites files is refused during an agent's turn** (pull, update, stash, apply), as sending annotations is.
- **The merge view is ours.** CodeMirror's merge package compares two texts and does not read git's conflict markers. The file's own text, with git's markers written as `zdiff3` by the commands yaa runs, is edited below two read-only editors with the sides; buttons above each conflict take a side. Rejected: only inline buttons without the sides, and a three-pane editor with aligned lines, which neither CodeMirror nor Monaco, the editor until `docs/decisions/0030-editor-codemirror.md`, gives building blocks for.
- **Sides are named by branch**, never "ours" and "theirs", which swap during a rebase.
- **Resolving with an agent** sends the files to the active chat and asks it not to stage or continue, so the user reviews first.
- **A stash is named by its commit**, since the worktrees share one list whose entries move.

Consequences: contracts gain `git.ts`, `git-protocol.ts` and `conflicts.ts`; the plugin API's `git` gains state, run, history and stash calls; the editor takes `merge` and `commit` targets. Core watches the repository's refs and the checkout's operation files. Annotations are not offered on a commit's diff.
