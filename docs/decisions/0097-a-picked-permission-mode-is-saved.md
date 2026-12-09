# 0097 A permission mode picked in a chat is saved

Status: decided, 2026-12-04.

Context: core applies the worktree's mode, else the default, whenever a chat's agent starts or resumes (`0038-permission-modes.md`, `0075-default-permission-mode.md`), so a mode picked in the composer was lost. The user asked for it to be saved, everywhere.

Decision:
- **A pick becomes the default**, `agents.permissionMode`, when it means a yaa mode. In a worktree with a mode of its own it replaces that mode instead. Supersedes the part of `0038` that let a pick last only until the agent next starts.
- **Only a value that applying the mode gives back is saved.** Claude Code's Plan means no mode, and Accept edits would come back as Auto, which allows more, so both stay the chat's own.
- **Only the user's picks.** Options that core or a feature such as reviews sets are not saved.
- **Running agents keep their mode**, as when the setting is changed (`0075`).

Consequences: picking Bypass in one chat makes new chats everywhere start in Bypass, except in worktrees with a mode of their own. A provider without `permissionModes` in its manifest saves nothing; Copilot maps `allow_all` (`0038`).
