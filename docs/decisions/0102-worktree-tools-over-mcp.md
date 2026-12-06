# 0102 Creating worktrees from an agent over MCP

Status: decided, 2026-12-06. Extends `docs/decisions/0079-agent-tools-over-mcp.md` and `docs/spec/02-worktrees.md`.

Context: While chatting in a worktree inside yaa, a user may ask the agent to spin up a new branch or worktree and hand off the task with a fresh, self-contained prompt, optionally choosing a different provider, model, version or thinking level. Later, M5 workflows (`docs/spec/10-workflows.md`) will also create worktrees and start configured agent turns.

Decision:
- **Core primitives:** Setup completion is exposed per worktree, and `AgentSessions` exposes a configured start (provider, model and `thought_level`) plus session inspection so both MCP tools and future workflows share one path.
- **MCP tools on `yaa`:** Core's `yaa` MCP server receives `{ worktree, sessionId }` per session and registers `worktree_list`, `worktree_agents` and `worktree_create`.
- **Target agent and model:** When `worktree_create` omits overrides, the new chat inherits the calling chat's provider, model and effort. When overrides are given (explicitly or naturally, such as `claude sonnet medium`, `sonnet 4.6 without thinking` or `neon orchestrator`), core resolves provider, model and thinking intent before creating the worktree so an invalid, ambiguous or disconnected target fails with why and leaves nothing on disk without silently falling back to another provider.
- **Setup wait and focus:** `worktree_create` returns without waiting for the worker's turn. When `.yaa/worktree.json` setup steps run, the new chat starts automatically once setup succeeds (skipping starting if setup fails, and recording an active error chat on the worktree if the deferred launch fails). The window keeps focus on the current worktree; the new worktree appears in the left menu with its derived state.
- **Guardrails:** New worktrees inherit `agents.permissionMode` and cannot raise it through tool arguments. A chat started automatically by `worktree_create` cannot call `worktree_create` during its autonomous first turn until the user sends a follow-up prompt.

Consequences: Agents inside yaa can list worktrees, inspect connected providers and models, and spawn worktrees with configured chats over the existing stdio MCP bridge. External clients outside yaa are left for a follow-up.
