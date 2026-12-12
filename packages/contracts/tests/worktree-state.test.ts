import { type WorktreeState, waiting } from "@yaa/contracts/worktree-state";
import { describe, expect, it } from "vitest";

const worktree = (id: string, archived = false) => ({ id, archived });

const all = [
	worktree("main"),
	worktree("tables"),
	worktree("queue"),
	worktree("spec"),
	worktree("old", true),
	worktree("here"),
	worktree("token"),
	worktree("footer"),
];

const states: Record<string, WorktreeState> = {
	tables: "running",
	queue: "error",
	spec: "attention",
	old: "attention",
	token: "attention",
	footer: "done",
};

describe("what waits on you", () => {
	it("counts waiting worktrees but yours, with the most urgent state", () => {
		expect(waiting(all, states, "here")).toEqual({
			count: 3,
			state: "attention",
		});
		expect(waiting(all, states, "token")).toEqual({
			count: 2,
			state: "attention",
		});
		expect(waiting(all, { footer: "done" }, undefined)).toEqual({
			count: 0,
		});
		expect(waiting(all, { tables: "running" }, undefined)).toEqual({
			count: 0,
		});
	});
});
