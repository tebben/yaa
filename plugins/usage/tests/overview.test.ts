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
		{ id: "w-main", branch: "main", path: "/repo", index: 0, settled: false },
		{
			id: "w-feat",
			branch: "feat/a",
			path: "/wt/a",
			index: 1,
			settled: false,
		},
		{
			id: "w-old",
			branch: "feat/old",
			path: "/wt/old",
			index: 2,
			settled: true,
		},
		{
			id: "w-idle",
			branch: "feat/idle",
			path: "/wt/idle",
			index: 3,
			settled: false,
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
	lastEnded,
	groups: [
		{
			provider: "claude",
			model: "claude-sonnet-4-5",
			agentTime: 1000,
			tokens: { input: 10, cached: 50, output: 5 },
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
	it("sums usage by provider and model across worktrees, most agent time first", () => {
		const groups = groupByModel([
			{
				worktree: "a",
				branch: "main",
				removed: false,
				lastEnded: 200,
				groups: [
					{
						provider: "claude",
						model: "m1",
						agentTime: 500,
						tokens: { input: 10, cached: 20, output: 5 },
					},
					{ provider: "copilot", model: "m2", agentTime: 900, tokens: null },
				],
			},
			{
				worktree: "b",
				branch: "feat",
				removed: false,
				lastEnded: 300,
				groups: [
					{
						provider: "claude",
						model: "m1",
						agentTime: 700,
						tokens: { input: 30, cached: 40, output: 15 },
					},
				],
			},
		]);
		expect(groups).toEqual([
			{
				provider: "claude",
				model: "m1",
				agentTime: 1200,
				tokens: { input: 40, cached: 60, output: 20 },
			},
			{ provider: "copilot", model: "m2", agentTime: 900, tokens: null },
		]);
	});
});

describe("worktreeRows", () => {
	it("places open, settled, and removed worktrees in order, newest activity first within each", () => {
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
			{ id: "w-old", kind: "settled", state: undefined, main: false },
			{ id: "w-gone", kind: "removed", state: undefined, main: false },
		]);
		expect(rows[0]?.usage).toEqual({
			agentTime: 1000,
			tokens: { input: 10, cached: 50, output: 5 },
		});
		expect(rows[1]?.usage).toBeUndefined();
	});
});
