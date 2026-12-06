// The usage the demo project's worktrees come with: turns of the three
// connected agents in their own shapes (docs/decisions/0104-token-buckets.md),
// priced and unpriced models, and a worktree whose agent reported no tokens.
import type { createUsageStore } from "@yaa/core/storage";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MINUTE = 60_000;

type Turn = {
	chat: string;
	provider: string;
	model: string;
	ago: number;
	minutes: number;
	// Input, output, reasoning (null where the agent reports none apart),
	// cache read and cache write, as the buckets are recorded.
	tokens: readonly [number, number, number | null, number, number];
};

// By the name of the scenario that makes the worktree; `main` is the default
// branch's worktree.
const turns: Record<string, readonly Turn[]> = {
	main: [
		{
			chat: "demo-main",
			provider: "copilot",
			model: "gpt-5",
			ago: 2 * DAY,
			minutes: 5,
			tokens: [6200, 1500, 400, 18_400, 2100],
		},
	],
	search: [
		{
			chat: "demo-search-1",
			provider: "claude",
			model: "claude-sonnet-5-5",
			ago: 2 * HOUR,
			minutes: 13,
			tokens: [24_800, 8400, null, 410_000, 36_000],
		},
		{
			chat: "demo-search-1",
			provider: "claude",
			model: "claude-sonnet-5-5",
			ago: 3 * HOUR,
			minutes: 9,
			tokens: [9100, 3300, null, 160_000, 12_000],
		},
		{
			chat: "demo-search-2",
			provider: "claude",
			model: "claude-opus-5-5",
			ago: DAY,
			minutes: 8,
			tokens: [11_200, 4100, null, 190_000, 21_000],
		},
		{
			chat: "demo-search-2",
			provider: "antigravity",
			model: "Orchestrator (Neon)",
			ago: DAY + HOUR,
			minutes: 6,
			tokens: [12_900, 7300, 4200, 310_000, 0],
		},
	],
	theme: [
		{
			chat: "demo-theme",
			provider: "claude",
			model: "claude-sonnet-5-5",
			ago: 5 * HOUR,
			minutes: 4,
			tokens: [9500, 3200, null, 120_000, 9000],
		},
	],
	experiment: [
		{
			chat: "demo-experiment",
			provider: "copilot",
			model: "Claude Opus 5.5",
			ago: 4 * DAY,
			minutes: 9,
			tokens: [15_400, 3600, 1500, 85_000, 21_000],
		},
	],
	"old-export": [
		{
			chat: "demo-old-export-recent",
			provider: "claude",
			model: "claude-sonnet-5-5",
			ago: 3 * DAY,
			minutes: 3,
			tokens: [8400, 2700, null, 64_000, 5200],
		},
		{
			chat: "demo-old-export-older",
			provider: "claude",
			model: "claude-sonnet-5-5",
			ago: 12 * DAY,
			minutes: 10,
			tokens: [19_000, 6200, null, 140_000, 11_000],
		},
	],
};

export const seedUsage = (
	usage: ReturnType<typeof createUsageStore>,
	project: string,
	scenario: string,
	worktree: { id: string; branch: string },
	now: number,
) => {
	for (const turn of turns[scenario] ?? []) {
		const [input, output, reasoning, cacheRead, cacheWrite] = turn.tokens;
		usage.add({
			endedAt: now - turn.ago,
			project,
			worktree: worktree.id,
			branch: worktree.branch,
			chat: turn.chat,
			provider: turn.provider,
			model: turn.model,
			tokens: {
				input,
				output: reasoning === null ? output : output - reasoning,
				reasoning,
				cacheRead,
				cacheWrite,
			},
			agentTime: turn.minutes * MINUTE,
			turn: true,
		});
	}
};
