# 0087 Input, cached and output tokens, the same for every agent

Status: replaced by `0104-token-buckets.md`, 2026-12-06 (decided 2026-12-01). Replaces what `0085-usage-without-cost.md` says about which token counts are recorded.

Context: agents do not split their tokens alike. The turn reports of 67 real turns in local chats, read on 2026-12-01:

| Agent | Turns | The total is | Cache in the input count | Reasoning |
| --- | --- | --- | --- | --- |
| Claude Code | 35 | input + output + cache reads and writes | no | not reported |
| Antigravity | 27 | input + output + cache reads and writes | no | inside output (one turn had no cache) |
| Copilot CLI | 5 | input + output | yes | inside output |

So the reported input holds cache reads for Copilot CLI and not for the others. In all three the total holds every token once and the output holds the reasoning. OpenAI's agents are not connected yet (unverified).

Decision:
- Usage records three counts. **Output** as reported. **Cached**, the cache reads. **Input**, the total less the other two, so new input and cache writes.
- The headline figure is input plus output, as `0085` says; cached tokens show apart.
- Reasoning is not recorded apart: it is part of the output, and Claude Code does not report it.
- One calculation serves all three agents. An agent whose output leaves its reasoning out would need its own, declared by its provider; none connected does.
- A report whose total is less than its cache reads and output counts no tokens.

Consequences: figures compare across agents. A new provider is checked against the rules that its total holds every token once and its output holds its reasoning.
