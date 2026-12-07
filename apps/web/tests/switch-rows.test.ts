import type { Project, Worktree } from "@yaa/contracts/projects";
import type { StateDetail, WorktreeState } from "@yaa/contracts/worktree-state";
import { describe, expect, it } from "vitest";
import {
	filterRows,
	projectRows,
	type SwitchSource,
	waiting,
	worktreeRows,
} from "../switch-rows.ts";

const worktree = (id: string, index: number, settled = false): Worktree => ({
	id,
	branch: `feat/${id}`,
	path: `/w/${id}`,
	index,
	settled,
});

const project = (name: string, worktrees: Worktree[]): Project => ({
	id: name,
	name,
	path: `/${name}`,
	defaultBranch: "main",
	worktrees,
});

const yaa = project("yaa", [
	worktree("main", 0),
	worktree("tables", 1),
	worktree("queue", 2),
	worktree("spec", 3),
	worktree("old", 4, true),
	worktree("here", 5),
]);
const api = project("api", [
	worktree("api-main", 0),
	worktree("token", 1),
	worktree("hooks", 2),
	worktree("footer", 3),
]);

const states: Record<string, WorktreeState> = {
	tables: "running",
	queue: "error",
	spec: "attention",
	old: "attention",
	token: "attention",
	hooks: "running",
	footer: "done",
};
const details: Record<string, StateDetail> = {
	tables: { since: 50, reason: { kind: "tool", text: "Editing table.ts" } },
	queue: { since: 30, reason: { kind: "error", text: "Rate limited" } },
	spec: { since: 20 },
	token: { since: 10, reason: { kind: "permission", text: "Allow Bash?" } },
	hooks: { since: 40 },
	footer: { since: 5, reason: { kind: "done", text: "#199 merged: x" } },
};
const source: SwitchSource = {
	projects: [yaa, api],
	states,
	details,
	visits: { main: 300, "api-main": 100, here: 400 },
};

describe("the worktree switcher's rows", () => {
	it("puts what waits on you first by state and age, then running, then recent", () => {
		expect(
			worktreeRows(source, "here").map(({ id, group }) => [id, group]),
		).toEqual([
			["token", "waiting"],
			["spec", "waiting"],
			["queue", "waiting"],
			["footer", "waiting"],
			["hooks", "running"],
			["tables", "running"],
			["main", "recent"],
			["api-main", "recent"],
		]);
	});

	it("leaves out where you are and what is settled, and keeps the reasons", () => {
		const rows = worktreeRows(source, "main");
		expect(rows.map(({ id }) => id)).not.toContain("main");
		expect(rows.map(({ id }) => id)).not.toContain("old");
		expect(rows.find(({ id }) => id === "here")).toMatchObject({
			group: "recent",
			since: 400,
		});
		expect(rows[0]).toMatchObject({ reason: "Allow Bash?", since: 10 });
	});

	it("lists projects by their most urgent worktree, with counts", () => {
		expect(projectRows(source, undefined)).toMatchObject([
			{
				id: "api",
				state: "attention",
				reason: "2 waiting, 1 running",
				worktrees: 4,
			},
			{
				id: "yaa",
				state: "attention",
				reason: "2 waiting, 1 running",
				worktrees: 5,
			},
		]);
		const quiet = { ...source, states: {}, details: {} };
		expect(projectRows(quiet, "api")).toMatchObject([
			{ id: "yaa", state: "idle", group: "recent", since: 400 },
		]);
	});
});

describe("the switcher's filter", () => {
	it("matches project and branch, and says where", () => {
		const matched = filterRows("api tok", worktreeRows(source, "here"));
		expect(matched.map(({ row }) => row.id)).toEqual(["token", "hooks"]);
		expect(matched[0]).toMatchObject({
			project: [0, 1, 2],
			branch: [5, 6, 7],
		});
		expect(filterRows("", worktreeRows(source, "here"))).toHaveLength(8);
	});

	it("does not match the reason", () => {
		expect(filterRows("Allow", worktreeRows(source, "here"))).toEqual([]);
	});
});

describe("what waits on you", () => {
	it("counts waiting worktrees but yours, with the most urgent state", () => {
		const all = [...yaa.worktrees, ...api.worktrees];
		expect(waiting(all, states, "here")).toEqual({
			count: 4,
			state: "attention",
		});
		expect(waiting(all, states, "token")).toEqual({
			count: 3,
			state: "attention",
		});
		expect(waiting(api.worktrees, { footer: "done" }, undefined)).toEqual({
			count: 1,
			state: "done",
		});
		expect(waiting(api.worktrees, { hooks: "running" }, undefined)).toEqual({
			count: 0,
		});
	});
});
