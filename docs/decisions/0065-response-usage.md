# 0065 What a response shows of its usage

Status: decided, 2026-11-29.

Context: Copilot in VS Code shows the model and credits of each response on hover, which the user likes, with the condition that yaa shows it only where the agents report it, with no workaround. Checked on 2026-11-29 with one small prompt to each agent:
- **Claude Code** (adapter 0.112.0): `usage_update` carries the model in `_meta["_claude/model"]`, `used`, `size` and the session's running cost in USD; the prompt response carries tokens.
- **Copilot CLI** 1.0.117: `usage_update` has only `used` and `size`; the prompt response has tokens. No model, no cost. The model list carries a multiplier per model (`copilotUsage`), which is a premium-request rate, not what a response cost.

Decision:
- A response shows the model, tokens, time and, when reported, cost. Core carries the model of a usage update (Claude Code's `_meta`); the chat takes a turn's cost as the running total less what it was at the prompt, and shows none when the total fell, as after the agent started again.
- The model is the one the agent says the usage is of, else the one picked in the options, so Copilot's `auto` shows as Auto.
- Copilot's multiplier shows only in the model menu (`0062-chat-composer-menus.md`), where it is a property of the model. Rejected: reading Copilot's own session files for credits, which is a workaround, and showing the multiplier as a cost.

Consequences: Copilot responses show no cost until the agent reports one. The Claude figure is the API price of the tokens, so on a subscription it is not what is charged.
