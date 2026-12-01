// Usage of tokens and agent time (docs/spec/08-usage-cost.md): part of the
// core protocol.
import * as z from "zod";

const count = z.number().int().nonnegative();

// Tokens summed over turns. `cached` is what was read from and written to the
// agent's cache, apart from `input`; `reasoning` is what the agent counts
// apart from `output`, 0 where output holds it.
const usageTokens = z.object({
	input: count,
	output: count,
	cached: count,
	reasoning: count,
});

// What the turns of one provider's agent on one model used. `agentTime` is in
// milliseconds; `tokens` is null when none of the turns reported any, and
// `model` when the agent named none.
export const usageGroup = z.object({
	provider: z.string(),
	model: z.string().nullable(),
	turns: count,
	agentTime: count,
	tokens: usageTokens.nullable(),
});

export type UsageTokens = z.infer<typeof usageTokens>;
export type UsageGroup = z.infer<typeof usageGroup>;

export const usageRequests = {
	// A worktree's usage, the most agent time first; `usage.changed` says when
	// to read it again.
	"usage.worktree": {
		params: z.object({ worktree: z.string() }),
		result: z.object({ groups: z.array(usageGroup) }),
	},
};

export const usageEvents = {
	"usage.changed": z.object({ worktree: z.string() }),
};
