// Usage of tokens and agent time (docs/spec/08-usage-cost.md): part of the
// core protocol.
import * as z from "zod";

const count = z.number().int().nonnegative();

// Tokens summed over turns, meaning the same for every agent
// (docs/decisions/0087-token-counts.md): `cached` is the input read back from
// the agent's cache, `input` the rest of it and `output` what the model wrote,
// its reasoning included.
const usageTokens = z.object({
	input: count,
	cached: count,
	output: count,
});

// What one provider's agent used on one model. `agentTime` is in
// milliseconds; `tokens` is null when the agent reported none, and `model`
// when it named none.
export const usageGroup = z.object({
	provider: z.string(),
	model: z.string().nullable(),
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
