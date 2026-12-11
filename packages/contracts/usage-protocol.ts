// Usage of tokens and agent time (docs/spec/08-usage-cost.md): part of the
// core protocol.
import * as z from "zod";
import { worktreeRequest } from "./projects.ts";
import { providerQuota } from "./providers.ts";

const count = z.number().int().nonnegative();

// How a provider's agent reports its tokens, declared in its manifest
// (docs/decisions/0104-token-buckets.md). Its `output` is taken to hold its
// reasoning, as every connected agent's does.
export const tokenReport = z.strictObject({
	// Its input count holds the cache reads and writes, which are taken out.
	inputHoldsCache: z.boolean().default(false),
	// Its report of a turn counts the session so far, not the turn, so the
	// previous turn's report is taken out.
	cumulative: z.boolean().default(false),
});

// Tokens summed over turns, meaning the same for every agent and not
// overlapping (docs/decisions/0104-token-buckets.md): `input` is new input,
// `output` what the model wrote less `reasoning`, which is null when the
// agent does not report it apart.
const usageTokens = z.object({
	input: count,
	output: count,
	reasoning: count.nullable(),
	cacheRead: count,
	cacheWrite: count,
});

// What one provider's agent used on one model. `agentTime` is in
// milliseconds; `tokens` is null when the agent reported none, and `model`
// when it named none. `cost` is the tokens' price in US dollars at API rates,
// null without tokens or a price for the model
// (docs/decisions/0103-usage-cost-estimate.md).
export const usageGroup = z.object({
	provider: z.string(),
	model: z.string().nullable(),
	agentTime: count,
	tokens: usageTokens.nullable(),
	cost: z.number().nullable(),
});

// What the turns that ended in a range used in one worktree, listed or
// removed. `lastEnded` is when the latest of them ended, in milliseconds
// since the epoch, and `branch` the branch of that turn. `firstStarted` is
// when the earliest of them began; `turns` counts the prompted ones,
// `longestTurn` is the agent time of the longest, in milliseconds, and
// `chats` the chats they were in. `request` is the latest change request
// core saw for the worktree's branch, for a removed one too.
export const projectWorktreeUsage = z.object({
	worktree: z.string(),
	branch: z.string(),
	removed: z.boolean(),
	request: worktreeRequest.nullable(),
	lastEnded: count,
	firstStarted: count,
	turns: count,
	longestTurn: count,
	chats: count,
	groups: z.array(usageGroup),
});

// The subscription limits of the agents on a worktree's machine, and the
// chat they apply to (docs/spec/08-usage-cost.md).
export const worktreeQuota = z.object({
	// The SSH host the worktree is on; null on this machine.
	host: z.string().nullable(),
	// Each provider whose agent is on a subscription there, in the order the
	// plugins contribute them.
	providers: z.array(providerQuota),
	// The worktree's active chat: its provider and the label of its model,
	// left out until the agent names it. Null while the worktree has no chat.
	chat: z
		.object({ provider: z.string(), model: z.string().exactOptional() })
		.nullable(),
});

export type TokenReport = z.infer<typeof tokenReport>;
export type WorktreeQuota = z.infer<typeof worktreeQuota>;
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
	// The subscription limits on the worktree's machine, as last read; read
	// first when there are none, and with `refresh` anew, both before it
	// answers. Ones read over a minute ago, or whose window started over
	// since, are read again after it answers; `usage.quotaChanged` says when.
	"usage.quota": {
		params: z.object({
			worktree: z.string(),
			refresh: z.boolean().exactOptional(),
		}),
		result: worktreeQuota,
	},
};

export const usageEvents = {
	"usage.changed": z.object({ worktree: z.string(), project: z.string() }),
	// New model prices arrived, so every cost read before is out of date.
	"usage.pricesChanged": z.object({}),
	// Limits were read, or a worktree's active chat or its model changed:
	// what `usage.quota` answers may differ.
	"usage.quotaChanged": z.object({}),
};
