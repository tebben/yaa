# 0075 A default permission mode that worktrees follow

Status: decided, 2026-11-30.

Context: `0038-permission-modes.md` stored a mode on every worktree, `ask` until it was changed. The user asked for a setting that picks the default, Manual unless changed, and for a shorter name for Claude Code's "Bypass permissions", which took too much of the composer.

Decision:
- **A setting, `agents.permissionMode`, on the Agents page**, `ask` unless changed. Supersedes the part of `0038` that gave a new worktree and the main checkout `ask`.
- **A worktree follows it until it is given a mode of its own** from the palette, which can also put it back on the default. A migration turns every stored `ask` into no mode, since an untouched worktree and one set to `ask` were stored the same. Rejected: copying the default into new worktrees, which would leave the setting without effect on the ones there are.
- **Applied when an agent starts or resumes.** Changing the setting leaves running agents as they are, so it does not undo a mode picked in a chat's composer.
- **yaa's names are Manual, Auto and Bypass**, in the setting and the palette.
- **A provider may shorten an agent's names** in its manifest (`permissionModes.names`); the composer shows them. Claude Code: `bypassPermissions` is "Bypass". Supersedes the part of `0062-chat-composer-menus.md` that showed the mode as the agent names it, for the named values.

Consequences: someone who set a worktree to `ask` before this change finds it following the default, and has to set it again if the default is loosened.
