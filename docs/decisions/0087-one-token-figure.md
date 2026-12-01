# 0087 One token figure for every agent

Status: decided, 2026-12-01. Replaces what `0085-usage-without-cost.md` says about which token counts are recorded and which one heads.

Context: `0085` headed usage with input plus output and listed reasoning and cached tokens apart. Agents do not split their tokens alike. The turn reports of 67 real turns in local chats, read on 2026-12-01:

| Agent | Turns | The total is | Cache in the input | Reasoning |
| --- | --- | --- | --- | --- |
| Claude Code | 35 | input + output + cache reads and writes | no | not reported |
| Antigravity | 27 | input + output + cache reads and writes | no | inside output (one turn had no cache) |
| Copilot CLI | 5 | input + output | yes | inside output |

So input plus output counted cache reads for Copilot CLI and not for the others. In all three the total holds every token once. OpenAI's agents are not connected yet (unverified).

Decision:
- Usage records two figures per row: cache reads, shown as cached, and the total less those, shown as tokens. Cache writes are new input, so they count as tokens, as they do for an agent that reports none.
- Input, output and reasoning are not recorded apart: no split of them means the same for every agent.
- A report whose total is less than its cache reads counts no tokens.

Consequences: figures compare across agents. A new provider is checked against the rule that its total holds every token once.
