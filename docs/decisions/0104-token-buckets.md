# 0104 Five token buckets, mapped per provider

Status: decided, 2026-12-06. Replaces `0087-token-counts.md`.

Context: cost needs the buckets priced apart: Anthropic bills cache writes at about 1.25 times the input rate and cache reads at about 0.1 times. 0087 folded cache writes into input and reasoning into output. The turn reports of 258 real turns in local chats, read on 2026-12-06 (every `turn.end` with tokens in the dev databases):

| Agent | Turns | Total is | Input holds cache | Reasoning (`thought`) |
| --- | --- | --- | --- | --- |
| Claude Code | 117 | input + output + cache reads + cache writes | no | not reported |
| Antigravity | 40 | input + output + cache reads (writes always 0) | no | reported, never above output |
| Copilot CLI | 101 | input + output | yes: reads and writes | reported, never above output |

So Antigravity and Copilot CLI do report reasoning, as part of `output` (the total shows it is not extra), which 0087 did not use, and Copilot CLI's input holds cache writes as well as reads, where 0087 took them for reads only. OpenAI's own agents are not connected (unverified).

Decision:
- Usage records five buckets per turn, none overlapping: **input** (new input), **output** (what the model wrote, less reasoning where that is reported apart), **reasoning** (null when the agent does not report it apart: it is then inside output), **cache read** and **cache write**.
- **A provider declares how its report maps**, with `tokenReport` in its manifest entry (`docs/spec/03-plugins.md`): `inputHoldsCache` (default false) says its input count holds cache reads and writes, so they are taken out of it. Copilot CLI sets it. Every connected agent reports reasoning inside its output, so reasoning is always taken out of output; a provider whose output leaves it out would get a flag when one is connected. The mapping is per provider, not per model: the Copilot CLI turns on Claude and GPT models alike fit it.
- A report whose buckets would come out negative counts no tokens (the total is not used: it only repeats the parts).
- **Total** is all five buckets summed, cache included, so it matches what the agent processed and what a bill is made of. The headline figures everywhere show it, the footer chip's too. Cache read is also shown apart, as a share of input read from cache.
- The usage table renames `cached_tokens` to `cache_read_tokens` and gains `cache_write_tokens`, `reasoning_tokens` and `turn` (1 for a prompted turn, 0 for work between turns). Rows recorded before keep their old meaning (cache writes inside input); there is no backfill (`no users yet`).

Consequences: figures compare across agents, and cost can be priced per bucket (`0103-usage-cost-estimate.md`). A new provider is checked against its real turn reports before it is added: whether its total holds every token once, whether its input holds the cache, whether its reasoning is inside its output.
