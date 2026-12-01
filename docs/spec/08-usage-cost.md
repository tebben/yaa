<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Usage tracking

Lands in: M4.

Every chat turn is recorded so the user can see how much agent work a worktree, a branch or a project took. Usage counts tokens and agent time, not money (`docs/decisions/0085-usage-without-cost.md`).

- **Sources:** the provider's events: the turn's tokens (input, output, cached, reasoning) when the agent reports them, the model the usage is of (`docs/decisions/0065-response-usage.md`), and the turn's agent time: from its prompt to its end, less the time a permission request or question waited on the user, so a turn left waiting overnight does not count the night. A turn whose agent reports no tokens still counts its time and its model.
- **Tokens shown:** the headline figure is input plus output, plus reasoning where the agent counts it apart. Cached tokens are listed on their own line, since an agent's cache reads are often many times the rest and would swamp a single total.
- **Usage table:** an append-only table in the app's SQLite database with one row per turn: when it ended, project, worktree id, branch, chat, provider, model, token counts and agent time. A worktree's row stays after its folder is removed, marked removed with its branch, so its usage and its place in the overview survive. The worktree id keeps a reused branch name from merging two unrelated worktrees. Recording starts when this lands; earlier turns are not backfilled.
- **Where it shows:** a footer chip for the current worktree with its tokens and agent time, with a breakdown by provider and model in its tooltip; in the project overview, per worktree and as project totals by provider and model, over a time range (`02-worktrees.md`). Large numbers are short: `950`, `12.4K`, `3.1M`.
- **Cost:** not recorded. A response still shows the cost its agent reports (`05-agents-chat.md`).
