import type { Project } from "@yaa/contracts/projects";
import type { ProjectWorktreeUsage } from "@yaa/contracts/usage-protocol";
import { describe, expect, it } from "vitest";
import {
	groupByModel,
	parseRange,
	rangeDays,
	worktreeRows,
} from "../overview.ts";

const project: Project = {
	id: "p",
	name: "repo",
	path: "/repo",
	defaultBranch: "main",
	worktrees: [
		{ id: "w-main", branch: "main", path: "/repo", index: 0, archived: false },
		{
			id: "w-feat",
			branch: "feat/a",
			path: "/wt/a",
			index: 1,
			archived: false,
		},
		{
			id: "w-old",
			branch: "feat/old",
			path: "/wt/old",
			index: 2,
			archived: true,
		},
		{
			id: "w-idle",
			branch: "feat/idle",
			path: "/wt/idle",
			index: 3,
			archived: false,
		},
	],
};

const entry = (
	worktree: string,
	branch: string,
	lastEnded: number,
	removed = false,
): ProjectWorktreeUsage => ({
	worktree,
	branch,
	removed,
	request: null,
	lastEnded,
	firstStarted: lastEnded - 1000,
	turns: 1,
	longestTurn: 1000,
	chats: 1,
	groups: [
		{
			provider: "claude",
			model: "claude-sonnet-4-5",
			agentTime: 1000,
			tokens: {
				input: 10,
				output: 5,
				reasoning: null,
				cacheRead: 50,
				cacheWrite: 0,
			},
			cost: 0.5,
		},
	],
});

describe("range helpers", () => {
	it("defaults unknown stored ranges to 7 days", () => {
		expect(parseRange(undefined)).toBe("7d");
		expect(parseRange("bad")).toBe("7d");
		expect(parseRange("30d")).toBe("30d");
		expect(parseRange("all")).toBe("all");
		expect(rangeDays("7d")).toBe(7);
		expect(rangeDays("30d")).toBe(30);
		expect(rangeDays("all")).toBeNull();
	});
});

describe("groupByModel", () => {
	it("sums usage by provider and model across worktrees, the costliest first, unpriced last", () => {
		const stats = { firstStarted: 0, turns: 1, longestTurn: 1, chats: 1 };
		const groups = groupByModel([
			{
				worktree: "a",
				branch: "main",
				removed: false,
				request: null,
				lastEnded: 200,
				...stats,
				groups: [
					{
						provider: "claude",
						model: "m1",
						agentTime: 500,
						tokens: {
							input: 10,
							output: 5,
							reasoning: null,
							cacheRead: 20,
							cacheWrite: 0,
						},
						cost: 1,
					},
					{
						provider: "copilot",
						model: "m2",
						agentTime: 900,
						tokens: {
							input: 1,
							output: 1,
							reasoning: null,
							cacheRead: 0,
							cacheWrite: 0,
						},
						cost: null,
					},
				],
			},
			{
				worktree: "b",
				branch: "feat",
				removed: false,
				request: null,
				lastEnded: 300,
				...stats,
				groups: [
					{
						provider: "claude",
						model: "m1",
						agentTime: 700,
						tokens: {
							input: 30,
							output: 15,
							reasoning: null,
							cacheRead: 40,
							cacheWrite: 0,
						},
						cost: 2,
					},
				],
			},
		]);
		expect(groups).toEqual([
			{
				provider: "claude",
				model: "m1",
				agentTime: 1200,
				tokens: {
					input: 40,
					output: 20,
					reasoning: null,
					cacheRead: 60,
					cacheWrite: 0,
				},
				cost: 3,
				unpriced: false,
			},
			{
				provider: "copilot",
				model: "m2",
				agentTime: 900,
				tokens: {
					input: 1,
					output: 1,
					reasoning: null,
					cacheRead: 0,
					cacheWrite: 0,
				},
				cost: null,
				unpriced: true,
			},
		]);
	});
});

describe("worktreeRows", () => {
	it("places open worktrees first, then archived and removed ones together, newest activity first within each", () => {
		const rows = worktreeRows(
			project,
			{ "w-feat": "running", "w-idle": "attention" },
			[
				entry("w-gone", "feat/gone", 900, true),
				entry("w-old", "feat/old", 400, false),
				entry("w-feat", "feat/a", 800, false),
			],
		);
		expect(
			rows.map(({ id, kind, state, main }) => ({ id, kind, state, main })),
		).toEqual([
			{ id: "w-feat", kind: "open", state: "running", main: false },
			{ id: "w-main", kind: "open", state: "idle", main: true },
			{ id: "w-idle", kind: "open", state: "attention", main: false },
			{ id: "w-gone", kind: "removed", state: undefined, main: false },
			{ id: "w-old", kind: "archived", state: undefined, main: false },
		]);
		expect(rows[0]?.usage).toEqual({
			agentTime: 1000,
			tokens: {
				input: 10,
				output: 5,
				reasoning: null,
				cacheRead: 50,
				cacheWrite: 0,
			},
			cost: 0.5,
			unpriced: false,
		});
		expect(rows[1]?.usage).toBeUndefined();
	});
});
