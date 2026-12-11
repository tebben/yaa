# 0050 Core owns annotations

Status: decided, 2026-11-28.

Context: annotations (M3 step 7) are drawn in the editor and in diffs, listed in a review panel, sent to the active chat, and in M4 filled with pull request review comments. Plugin services and an editor extension point do not exist.

Decision:
- Core stores annotations per worktree and re-anchors them with pure functions. Plugins read and change them through the plugin API.
- The editor plugin draws them, since it owns the code editor.
- Which chat of a worktree is active is state core holds, so any view can send to it.

Rejected: an annotations plugin, which first needs an editor extension point and plugin services, both only for built-in code today.

Consequences: step 7 adds annotations and the active chat to contracts, core and the plugin API. The editor extension contribution point waits for a plugin that needs it.
