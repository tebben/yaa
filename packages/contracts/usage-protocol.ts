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

// What the turns that ended in a range used in one worktree, listed or
// removed. `lastEnded` is when the latest of them ended, in milliseconds
// since the epoch, and `branch` the branch of that turn.
export const projectWorktreeUsage = z.object({
	worktree: z.string(),
	branch: z.string(),
	removed: z.boolean(),
	lastEnded: count,
	groups: z.array(usageGroup),
});

export type UsageTokens = z.infer<typeof usageTokens>;
export type UsageGroup = z.infer<typeof usageGroup>;
export type ProjectWorktreeUsage = z.infer<typeof projectWorktreeUsage>;

export const usageRequests = {
	// A worktree's usage, the most agent time first; `usage.changed` says when
	// to read it again.
	"usage.worktree": {
		params: z.object({ worktree: z.string() }),
		result: z.object({ groups: z.array(usageGroup) }),
	},
	// A project's usage by worktree, the latest turn first, of the turns that
	// ended at or after `since` (milliseconds since the epoch; null for all).
	// Only worktrees with such turns are listed.
	"usage.project": {
		params: z.object({
			project: z.string(),
			since: count.nullable(),
		}),
		result: z.object({ worktrees: z.array(projectWorktreeUsage) }),
	},
};

export const usageEvents = {
	"usage.changed": z.object({ worktree: z.string(), project: z.string() }),
};
