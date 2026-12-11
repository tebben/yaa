import type { Project, Worktree } from "@yaa/contracts/projects";
import type { StateDetail, WorktreeState } from "@yaa/contracts/worktree-state";
import { describe, expect, it } from "vitest";
import {
	canDismissRow,
	filterRows,
	initialSelection,
	projectRows,
	rowKey,
	type SwitchSource,
	waiting,
	worktreeRows,
} from "../switch-rows.ts";

const worktree = (id: string, index: number, archived = false): Worktree => ({
	id,
	branch: `feat/${id}`,
	path: `/w/${id}`,
	index,
	archived,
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
	it("pins the active row first, then waiting by state and age, running, and recent", () => {
		expect(
			worktreeRows(source, "here").map(({ id, group }) => [id, group]),
		).toEqual([
			["here", "active"],
			["token", "waiting"],
			["spec", "waiting"],
			["queue", "waiting"],
			["hooks", "running"],
			["tables", "running"],
			["main", "recent"],
			["api-main", "recent"],
			["footer", "recent"],
		]);
	});

	it("pins the active row first, leaves out what is archived, and keeps the reasons", () => {
		const rows = worktreeRows(source, "main");
		expect(rows[0]).toMatchObject({ id: "main", group: "active" });
		expect(rows.map(({ id }) => id)).not.toContain("old");
		expect(rows.find(({ id }) => id === "here")).toMatchObject({
			group: "recent",
			since: 400,
		});
		expect(rows[1]).toMatchObject({ reason: "Allow Bash?", since: 10 });
	});

	it("gives a quiet worktree its issue as the reason", () => {
		const issue = { tracker: "t", key: "API-7", title: "Hooks", url: "u" };
		const hooks = { ...worktree("hooks", 2), issue };
		const withIssue = {
			...source,
			projects: [project("api", [hooks])],
			states: {},
		};
		expect(worktreeRows(withIssue, undefined)).toMatchObject([
			{ id: "hooks", reason: "API-7 Hooks" },
		]);
		expect(worktreeRows({ ...withIssue, states }, undefined)).toMatchObject([
			{ id: "hooks", state: "running" },
		]);
		expect(
			worktreeRows({ ...withIssue, states }, undefined)[0],
		).not.toHaveProperty("reason");
	});

	it("lists projects by their most urgent worktree, pinning the active one first", () => {
		expect(projectRows(source, undefined)).toMatchObject([
			{
				id: "api",
				state: "attention",
				summary: "1 waiting, 1 running",
				reason: "feat/token: Allow Bash?",
			},
			{
				id: "yaa",
				state: "attention",
				summary: "2 waiting, 1 running",
				reason: "feat/spec",
			},
		]);
		const quiet = { ...source, states: {}, details: {} };
		const rows = projectRows(quiet, "api");
		expect(rows).toMatchObject([
			{ id: "api", group: "active", summary: "4 worktrees" },
			{ id: "yaa", state: "idle", group: "recent", since: 400 },
		]);
		expect(rows[1]).toMatchObject({ summary: "5 worktrees" });
		expect(rows[1]).not.toHaveProperty("reason");
	});

	it("numbers rows 1 to 9, then 0 for the tenth, and none after", () => {
		expect(Array.from({ length: 11 }, (_, index) => rowKey(index))).toEqual([
			"1",
			"2",
			"3",
			"4",
			"5",
			"6",
			"7",
			"8",
			"9",
			"0",
			undefined,
		]);
	});

	it("focuses row 2 only when already viewing a pinned active row", () => {
		const rows = worktreeRows(source, "here");
		expect(initialSelection(rows, false, true)).toBe(1);
		expect(initialSelection(rows, false, false)).toBe(0);
		expect(initialSelection(rows, true, true)).toBe(0);
		expect(initialSelection(rows.slice(0, 1), false, true)).toBe(0);
		expect(initialSelection(worktreeRows(source, undefined), false, true)).toBe(
			0,
		);
	});

	it("allows dismissing error and unread worktree rows only", () => {
		const rows = worktreeRows(
			{ ...source, states: { ...states, main: "unread" } },
			"here",
		);
		const dismissible = rows.filter(canDismissRow).map(({ id }) => id);
		expect(dismissible).toEqual(["queue", "main"]);
		expect(projectRows(source, undefined).some(canDismissRow)).toBe(false);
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
		expect(filterRows("", worktreeRows(source, "here"))).toHaveLength(9);
	});

	it("does not match the reason", () => {
		expect(filterRows("Allow", worktreeRows(source, "here"))).toEqual([]);
	});
});

describe("what waits on you", () => {
	it("counts waiting worktrees but yours, with the most urgent state", () => {
		const all = [...yaa.worktrees, ...api.worktrees];
		expect(waiting(all, states, "here")).toEqual({
			count: 3,
			state: "attention",
		});
		expect(waiting(all, states, "token")).toEqual({
			count: 2,
			state: "attention",
		});
		expect(waiting(api.worktrees, { footer: "done" }, undefined)).toEqual({
			count: 0,
		});
		expect(waiting(api.worktrees, { hooks: "running" }, undefined)).toEqual({
			count: 0,
		});
	});
});
