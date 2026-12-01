<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Usage tracking

Lands in: M4.

Every chat turn is recorded so the user can see how much agent work a worktree, a branch or a project took. Usage counts tokens and agent time, not money (`docs/decisions/0085-usage-without-cost.md`).

- **Sources:** the provider's events: the turn's tokens (input, output, cached, reasoning) when the agent reports them, the model the usage is of (`docs/decisions/0065-response-usage.md`), and the turn's agent time: from its prompt to its end, less the time a permission request or question waited on the user, so a turn left waiting overnight does not count the night. A turn whose agent reports no tokens still counts its time and its model.
- **Turns:** a prompt starts one, a message sent into it does not, and it ends when the agent ends it, fails or is stopped. Settling or finishing a worktree stops a running turn, which counts until then; one cut off by yaa closing counts until the last that was heard of it. Work an agent does on its own between turns is not counted.
- **Tokens shown:** the headline figure is input plus output, plus reasoning where the agent counts it apart, which is where the turn's total has room for it beside the other counts. Cached tokens, read and written together, are listed apart, since an agent's cache reads are often many times the rest and would swamp a single total.
- **Usage table:** an append-only table in the app's SQLite database with one row per turn: when it ended, project, worktree id, the branch checked out then (the worktree's own where there is none), chat, provider, model, token counts and agent time. The database keeps each finished worktree as removed, with its branch, so its usage and its place in the overview survive its folder. The worktree id keeps a reused branch name from merging two unrelated worktrees. Removing a project forgets its removed worktrees with the rest, and leaves the usage rows. Recording starts when this lands; earlier turns are not backfilled.
- **Where it shows:** a footer chip for the current worktree with its tokens and agent time, once a turn has ended there, with cached tokens and a breakdown by provider and model in its tooltip; in the project overview, per worktree, removed ones included, and as project totals by provider and model, over a time range (`02-worktrees.md`). Large numbers are short: `950`, `12.4K`, `3.1M`.
- **Cost:** not recorded. A response still shows the cost its agent reports (`05-agents-chat.md`).
