# 0076 Client-side Bypass mode for agents without one in ACP

Status: decided, 2026-11-30.

Context: `0038-permission-modes.md` rejected core answering permission requests itself, because core cannot make an agent ask for more than its own mode allows or classify risk better than the agent's Auto mode. Antigravity CLI (`agy acp`) exposes `default`, `accept-edits`, `auto` and `plan` in its ACP `mode` option, but no bypass value — its `--dangerously-skip-permissions` flag is process-wide and still reports `mode: "default"` over ACP, so the composer neither shows Bypass nor lets the user switch in or out of it.

Decision:
- **Partial mode mappings.** `permissionModes.values` may omit modes an agent does not offer natively.
- **Opt-in `clientBypass`.** A provider whose agent lacks a native bypass value in its mode option may set `permissionModes.clientBypass: true`. Core appends a `Bypass` choice to that option, puts the agent in its Auto (`risky`) mode underneath when Bypass is selected, auto-approves any remaining `session/request_permission` requests (including pending ones), and stops auto-approving when another mode is picked. Supersedes the blanket rejection in `0038` for `allow` only; `ask` and `risky` remain the agent's own modes.

Consequences: Antigravity chats show Bypass in the composer when Settings or the worktree is set to Bypass, and can switch between Default, Accept edits, Auto, Plan and Bypass live without restarting the agent.
