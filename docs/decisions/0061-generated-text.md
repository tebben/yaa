# 0061 Generated text: core runs one-shots, the user picks the model

Status: decided, 2026-11-29. The typed-text hint is superseded by `0098-typed-text-instructs-the-commit-message.md`.

Context: M3 step 6 builds generated text (`0007-generated-text-model.md`). The spec gave each provider an optional `complete(prompt, model)`, but core already holds every ACP session and a provider only says how to start its agent.

Decision:
- **One-shot in core.** Core runs a one-shot over ACP for any provider: one session, one prompt, closed and deleted. Providers have no `complete()`; rejected, as each plugin would need its own way to run an agent.
- **No default model.** A task has no model until the user picks one. Rejected: a cheap model of the first ready agent, or the agent's own default, both of which spend without the user's choice.
- **Commit message.** From the staged changes, or all changes when nothing is staged; typed text is a hint and is replaced. The default prompt follows the style of the repository's recent subjects.
- **Branch name.** Ctrl G in the new worktree's name step turns the typed description into a name to edit or accept. Rejected: a setting that generates and creates at once, which gives no chance to correct the name.

Consequences: an agent that cannot take a one-shot would fail when asked rather than be left out of the list. A one-shot starts a fresh agent each time, which takes seconds, longer on Copilot CLI (`0014-acp-coverage.md`). Claude Code adds a co-author line to commit messages unless the prompt says not to.
