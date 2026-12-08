import type { ProjectWorktreeUsage } from "@yaa/contracts/usage-protocol";
import { describe, expect, it } from "vitest";
import { worktreeDetails } from "../overview.ts";

const entry: ProjectWorktreeUsage = {
	worktree: "w",
	branch: "feat",
	removed: false,
	request: null,
	lastEnded: 9000,
	firstStarted: 1000,
	turns: 4,
	longestTurn: 3000,
	chats: 2,
	groups: [
		{
			provider: "copilot",
			model: "Auto",
			agentTime: 2000,
			tokens: {
				input: 10,
				output: 20,
				reasoning: null,
				cacheRead: 0,
				cacheWrite: 0,
			},
			cost: null,
		},
		{
			provider: "claude",
			model: "claude-opus-5-5",
			agentTime: 6000,
			tokens: {
				input: 100,
				output: 200,
				reasoning: 50,
				cacheRead: 900,
				cacheWrite: 0,
			},
			cost: 3,
		},
		{
			provider: "claude",
			model: "claude-sonnet-5-5",
			agentTime: 2000,
			tokens: {
				input: 10,
				output: 10,
				reasoning: null,
				cacheRead: 0,
				cacheWrite: 0,
			},
			cost: 1,
		},
	],
};

describe("worktreeDetails", () => {
	const details = worktreeDetails(entry);

	it("lists models costliest first with the unpriced one last, and counts it", () => {
		expect(details.models.map(({ model }) => model)).toEqual([
			"claude-opus-5-5",
			"claude-sonnet-5-5",
			"Auto",
		]);
		expect(details.unpriced).toBe(1);
		expect(details.total).toMatchObject({
			agentTime: 10_000,
			cost: 4,
			unpriced: true,
		});
	});

	it("works out the per-turn figures, the cache hit and the top model's share", () => {
		expect(details).toMatchObject({
			costPerTurn: 1,
			timePerTurn: 2500,
			turns: 4,
			cacheHit: 900 / 1020,
		});
		expect(details.topModel?.share).toBe(0.75);
		expect(worktreeDetails({ ...entry, turns: 0 })).toMatchObject({
			costPerTurn: null,
			timePerTurn: null,
		});
	});
});
