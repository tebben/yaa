# 0085 Usage counts tokens and agent time, not cost

Status: replaced by `0103-usage-cost-estimate.md`, 2026-12-06 (decided 2026-12-01).

Context: the usage spec planned a cost ledger: cost as the agent reports it, else computed from a bundled price table such as LiteLLM's, with user overrides. The user doubts that a cost figure means anything here. Many users run agents on a subscription (Claude Pro or Max, Gemini, Copilot), where the price of the tokens is not what is billed. Claude Code reports an API-price estimate. Copilot CLI reports none, and bills premium requests by a multiplier (`0065-response-usage.md`). A price table goes stale and would need upkeep.

Decision:
- The usage table records, per turn: provider, model, tokens (input, output, cached, reasoning) when the agent reports them, and agent time from the prompt to the turn's end less the time spent waiting on the user's answers, with the project, worktree id, branch and chat.
- No cost is recorded or computed, and no price table ships. A response in the chat still shows the cost its agent reports, as `0065-response-usage.md` decided, since there it is the agent's own figure for one response.
- The headline token figure is input plus output; cached tokens show apart, since cache reads often outnumber the rest many times over.
- Recording starts when the feature lands; nothing is backfilled.
- Worktrees stay in the database after their folder is removed, marked removed, so the overview lists them with their usage.
- Rejected: storing the reported cost anyway for later. A column that nothing shows is dead data, and a total over agents that report it and agents that do not would mislead.

Consequences: the overview, the footer chip and the workflow runs panel show tokens and agent time. Cost budgets stay out of scope (`0003-v1-scope.md`). Adding cost later needs a new decision that says what the figure means on a subscription.
