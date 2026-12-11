# 0037 Archive or delete a worktree

Status: decided, 2026-11-27; revised 2026-12-11.

Context: finishing offered "close it, keep the folder and the branch", which deleted the worktree's row. The folder, its branch and, since session restore, its chats stayed behind with nothing in yaa pointing at them: the user could not see, reopen or later remove them. The user asked for a settle option and for what removing a worktree should do. On 2026-12-11 the user found "settle" unclear, and the finish picker's choices (settle, remove the folder, also the branch, also the branch on the remote) hard to tell apart: a removed folder with a kept branch was a worktree they could never find again.

How others do it (checked 2026-11-27):
- Orca: Delete removes the folder and the branch, with confirmation and a force delete when git refuses; a branch with unmerged commits gets a review step. Sleep closes a worktree's terminals and agents and keeps resumable sessions; a sleeping worktree stays in the sidebar, behind a filter, and opening it relaunches its agents with their resume flags. Archive is documented only as removal. ([docs](https://orca.dev/docs/model/worktrees), [sleep](https://orca.dev/docs/agents/hibernation))
- T3 Code: threads are archived, hidden from the sidebar and listed in settings to unarchive or delete; the worktree is removed only when a thread is deleted, after asking, and the branch stays. ([PR 1359](https://github.com/pingdotgg/t3code/pull/1359), [git workflow guide](https://www.mintlify.com/pingdotgg/t3code/guides/git-workflow))

Decision:
- **Two ways to put a worktree away, named for what they do:** Archive and Delete. Rejected: "settle", which users did not understand, and one Finish picker of four steps.
- **Archive** keeps the worktree's row, folder, branch, index, chats, layout and terminals' directories; its agents, terminals, file watches and setup end, as in Orca's sleep. It loses nothing, so it acts at once, from the hovered worktree's button, with Undo in the footer, unless something runs there; then the dialog asks first.
- **Delete** removes the folder, the local branch and the chats, and the branch on the remote only when its pull or merge request is merged and the remote still has it. An open request keeps its branch on the remote, so the request stays checkable out. Rejected: removing the folder and keeping the branch, which leaves a branch nothing in yaa leads back to.
- **One dialog, Archive or delete,** with both choices as cards in fixed places, keys A and D, and no default on Enter. The Delete card lists what goes, the work it loses first; deleting lost work takes Shift D. Delete is marked suggested when it loses nothing, nothing runs and no request is open, Archive otherwise.
- **Shown, folded.** A project's archived worktrees sit under an Archived row below its branch graph, folded at first, outside Alt J, Alt K and Alt A. Rejected: hiding them in settings, as T3 Code does, which puts a worktree with uncommitted work out of sight.
- **Restore** by selecting one, its button, or the palette; refused when the folder is gone. Its chats resume their agents on demand (`docs/decisions/0036-session-restore.md`). An archived worktree's Delete opens the dialog with only Delete.
- Rejected: forgetting a worktree and keeping its folder, which is how stray folders were left before.

Consequences: the protocol has `worktrees.archive`, `worktrees.restore`, `worktrees.deleteCheck` and `worktrees.delete` in place of the finish requests, and worktrees carry `archived`. An archived worktree still holds its index, so its ports stay free for it. Removing a project still forgets all its worktrees, archived ones included, and leaves their folders. The file keeps its name so links to it hold.
