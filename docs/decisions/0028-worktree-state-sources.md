# 0028 Worktree state: sources and how long each keeps its state

Status: decided, 2026-11-26.

Context: `docs/spec/02-worktrees.md` names the five states, what sets them and the order that combines them, but not when Error and Done end, whether setup counts as Running, or what a restart does to work under way.

Decision:
- Setup and teardown steps are a source of their own: Running while they run, Error when they fail.
- A chat's Error lasts until that chat's next turn or until the user dismisses the worktree's error (`worktree.error.dismissed`). Failed steps end with the next turn in the worktree, the next steps run, or error dismissal. Dismissing resets only errored sources to idle, leaving any other active source (such as a running chat or waiting request) intact and keeping the failure in the chat transcript or terminal output.
- The user can also mark a worktree's unread replies read without opening it (`worktree.unread.dismissed`). Live Needs attention requests cannot be dismissed without answering or cancelling.
- The done mark is the user's, and a turn or steps starting remove it: a worktree being worked in is not ready to finish.
- On start core treats a turn under way as over (Idle) and running steps as failed, as it records them when it quits. Errors and the done mark survive.
- Core logs its own small events for turns, requests, dismissals and the done mark, not the agent's events, which would put transcripts in the event log.

Rejected: forbidding error dismissal (once the worktree switcher turned Error into a pinned waiting item and rail/footer badge, an un-dismissible error permanently nagged when intentionally parked for later); an "acknowledged error" flag beside the state (contradicts the single meaning of Error across badges, `Alt A` and the switcher); keeping the done mark across new work, so an old mark would come back after each turn.

Consequences: until chats are restored (M2 step 7), a chat that failed before a restart cannot take another turn, so its worktree stays in Error.
