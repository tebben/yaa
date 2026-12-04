<!-- Part of the yaa spec. Imported from the planning doc; this repo is now the source of truth. -->

## Usage tracking

Lands in: M4.

Every chat turn is recorded, as is what an agent does on its own between turns, so the user can see how much agent work a worktree, a branch or a project took. Usage counts tokens and agent time, not money (`docs/decisions/0085-usage-without-cost.md`).

- **Sources:** the provider's events: a turn's tokens when the agent reports them, the model the usage is of (`docs/decisions/0065-response-usage.md`), and agent time, less the time a permission request or question waited on the user, so work left waiting overnight does not count the night. Work whose agent reports no tokens still counts its time and its model.
- **Turns:** a prompt starts one, a message sent into it does not, and it ends when the agent ends it, fails or is stopped. Its time runs from the prompt to that end. Settling or finishing a worktree stops a running turn, which counts until then; one cut off by yaa closing counts until the last that was heard of it.
- **Work between turns:** an agent that says when it works (`05-agents-chat.md`) can go on after a turn, or start again by itself, as when a background task ends. That time counts until it stops or the next prompt, if it is a second or more; less is the agent settling after a turn. Agents report no tokens for it.
- **Tokens:** three counts that mean the same for every agent (`docs/decisions/0087-token-counts.md`). **Output** is what the model wrote, its reasoning included. **Cached** is the input read back from the agent's cache. **Input** is the rest of the input, cache writes included: the turn's total less the other two. The headline figure is input plus output, since cache reads are often many times the rest and would swamp it.
- **Usage table:** an append-only table in the app's SQLite database with one row per turn or stretch of work between turns: when it ended, project, worktree id, the branch checked out then (the worktree's own where there is none), chat, provider, model, the three token counts and agent time. Recording starts when this lands; earlier turns are not backfilled.
- **Kept:** usage outlives what it was of. The database keeps each finished worktree as removed, with its branch, so its usage and its place in the overview survive its folder. Removing a project keeps its usage and its worktrees as removed ones, and adding the same folder again brings them back to it. The worktree id keeps a reused branch name from merging two unrelated worktrees.
- **Where it shows:** a chip at the footer's right for the current worktree with its tokens and agent time, once a turn has ended there, with input, cached and output tokens, in total and by provider and model, in its tooltip; in the project overview, per worktree, removed ones included, and as project totals by provider and model, over a time range (`02-worktrees.md`). Large numbers are short: `950`, `12.4K`, `3.1M`.
- **Cost:** not recorded. A response still shows the cost its agent reports (`05-agents-chat.md`).
