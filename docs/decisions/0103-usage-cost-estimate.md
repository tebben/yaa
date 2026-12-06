# 0103 Usage shows cost as an estimate at API rates

Status: decided, 2026-12-06. Replaces `0085-usage-without-cost.md`.

Context: 0085 left cost out because on a subscription the price of the tokens is not what is billed. The user wants the figure anyway: it says which worktrees and models take the most work, as tokscale's cost column does, and it shows what a subscription saves against pay-as-you-go.

Decision:
- The overview and the details of a worktree show **cost**: tokens times the model's list price per token. It is an estimate at API rates. On a subscription (Claude Pro or Max, Copilot, Gemini) it is not what is billed, and the UI says so where the figure is large: "API-rate estimate, not what a subscription bills".
- **Computed when read, never stored.** The usage table keeps tokens only, so a corrected price or a better name match changes old figures. Core adds `cost` to each usage group it returns; it is null when the group has no tokens or its model has no price.
- **Prices** come from LiteLLM's `model_prices_and_context_window.json` (the table tokscale reads first). Core fetches it, keeps the rates it uses in a file in the data folder, and fetches again when the copy is a day old. Offline, or when the fetch fails, the kept copy stays in use; with none, no model has a price. The fields used: `input_cost_per_token`, `output_cost_per_token`, `cache_read_input_token_cost`, `cache_creation_input_token_cost`, `output_cost_per_reasoning_token`. Verified against the file on 2026-12-06: flat object of model name to fields, about 7300 entries, a `sample_spec` entry to skip.
- **Rates per bucket** (`0104-token-buckets.md`): input at the input rate; output at the output rate; reasoning at `output_cost_per_reasoning_token` when the model has one, else the output rate (every connected agent reports reasoning as part of its output, so it costs what output does); cache reads and writes at their own rates, each falling back to the input rate when the table has none (OpenAI models have no write rate).
- **Not used:** the `*_above_200k_tokens` tiers and batch, flex and priority rates. A turn's tokens add up many requests, so the size of one request is unknown. Long-context requests are therefore understated.
- **Names.** The model of a turn is an id for Claude Code (`claude-opus-5-5`) and a label for Antigravity and Copilot CLI (`Claude Opus 5.5`, `Auto`). A pure function reduces a name to a key: lower case, no `[1m]` suffix, no date suffix (`-20251101`, `@20251101`), no provider prefix, runs of spaces, dots and underscores as one dash. The table's names are reduced the same way, a bare name winning over a prefixed one. A model that matches nothing, such as `Auto` or `Gemini 4 Neon`, is unpriced.
- **Unpriced models** are left out of every total and show as `—`, never `$0.00`. A row or total that leaves some out shows its figure with an asterisk, and the details name how many models are unpriced.
- A response in the chat still shows the cost its agent reports (`0065-response-usage.md`).

Consequences: the usage spec, the overview and the glossary drop "never money". The footer chip stays tokens and agent time. Cost budgets stay out of scope (`0003-v1-scope.md`). Rejected: a price table that ships with the app (goes stale), user price overrides (not asked for), storing the cost per turn (fixes need a backfill).
