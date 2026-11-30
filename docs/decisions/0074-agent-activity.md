# 0074 Agent activity: what Claude Code says apart from turns

Status: decided, 2026-11-30.

Context: a worktree's state came from turns yaa started. Claude Code ends a turn while a background command runs, and starts work of its own when it ends, so the worktree showed Idle while the agent waited and while it worked. Checked in `@agentclientprotocol/claude-agent-acp` 0.112.0: a session whose `_meta.claudeCode.emitRawSDKMessages` names SDK messages gets them as `_claude/sdkMessage` notifications.

Decision:
- The Claude provider asks for `session_state_changed` and `background_tasks_changed`. Core turns them into the `agent.working` and `agent.waiting` events, which add to `0028-worktree-state-sources.md` as sources of a chat's Running.
- Both messages give the whole of the state, not a start and an end, so a lost one leaves nothing stuck. Core takes both back when the agent is gone.
- A background task alone is Running, not a state of its own: the agent goes on by itself.
- The git guard and the restart command count an agent working on its own as a turn. A background task alone does not.

Rejected: declaring the adapter's `asyncTasks` capability, which it gives to a client that presents itself as JetBrains AIR, and which would change how other updates arrive.

Consequences: an adapter update has to re-check the notification. Other providers report neither, until they say how.
