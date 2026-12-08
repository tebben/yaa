import { describe, expect, it } from "vitest";
import { branchStage, commitLabel, syncStep } from "../branch-stage.ts";
import type { RepoState } from "../git.ts";

const state: RepoState = {
	branch: "feat",
	operation: null,
	sides: { current: "main", incoming: "feat" },
	upstream: { name: "origin/feat", ahead: 0, behind: 0, rewritten: false },
	publishRemote: "origin",
	defaultBranch: "main",
	base: { name: "main", behind: 1, ahead: 2 },
	fetchedAt: null,
	task: null,
};
const upstream = (ahead: number, behind: number, rewritten = false) => ({
	...state,
	upstream: { name: "origin/feat", ahead, behind, rewritten },
});

describe("syncStep", () => {
	it("publishes, pushes or pulls by where the branch stands", () => {
		expect(syncStep({ ...state, upstream: null })?.kind).toBe("publish");
		expect(syncStep(upstream(0, 0))).toBeUndefined();
		expect(syncStep(upstream(2, 0))?.kind).toBe("push");
		expect(syncStep(upstream(0, 3))?.runs).toEqual([
			{ kind: "pull", method: "fastForward" },
		]);
		expect(syncStep(upstream(2, 1))?.runs).toEqual([
			{ kind: "pull", method: "rebase" },
			{ kind: "push", force: false },
		]);
	});

	it("force pushes only over commits the branch had, never the default one", () => {
		expect(syncStep(upstream(5, 2, true))?.runs).toEqual([
			{ kind: "push", force: true },
		]);
		const main = upstream(5, 2, true);
		expect(
			syncStep({
				...main,
				upstream: { ...main.upstream, name: "origin/main" },
			})?.kind,
		).toBe("pullAndPush");
	});

	it("offers nothing while git is stopped, detached or without a remote", () => {
		const rebase = {
			kind: "rebase" as const,
			step: 1,
			total: 2,
			commit: null,
			subject: null,
		};
		expect(syncStep({ ...upstream(1, 0), operation: rebase })).toBeUndefined();
		expect(syncStep({ ...state, branch: null })).toBeUndefined();
		expect(
			syncStep({ ...state, upstream: null, publishRemote: null }),
		).toBeUndefined();
	});
});

describe("branchStage", () => {
	const at = (
		changes: number,
		request: {
			number: number;
			state: "open" | "draft" | "merged" | "closed";
		} | null,
		overrides: Partial<RepoState> = {},
	) => branchStage({ state: { ...state, ...overrides }, changes, request });
	const done = (stage: ReturnType<typeof branchStage>) =>
		stage?.steps.filter((one) => one.done).map((one) => one.step);
	const open = { number: 212, state: "open" as const };

	it("starts at commit, with nothing to do until there are changes", () => {
		const fresh = at(0, null, {
			upstream: null,
			base: { name: "main", behind: 0, ahead: 0 },
		});
		expect(fresh?.now).toBe("commit");
		expect(fresh?.next).toBe("commit");
		expect(done(fresh)).toEqual([]);
		expect(at(3, null, { upstream: null })?.next).toBe("commit");
	});

	it("creates the request once there are commits, pushing them first", () => {
		const unpublished = at(0, null, { upstream: null });
		expect(unpublished?.now).toBe("push");
		expect(unpublished?.next).toBe("request");
		expect(at(0, null)?.now).toBe("request");
		expect(at(0, null)?.next).toBe("request");
	});

	it("goes back to commit and push for work after the request", () => {
		const changed = at(2, open, upstream(1, 0));
		expect(changed?.now).toBe("commit");
		expect(changed?.next).toBe("commit");
		expect(done(changed)).toEqual(["request"]);
		const committed = at(0, open, upstream(1, 0));
		expect(committed?.now).toBe("push");
		expect(committed?.next).toBe("sync");
		expect(committed?.sync?.label).toBe("Push 1 commit");
		expect(at(0, open)?.next).toBe("merge");
		expect(at(0, open)?.now).toBe("merge");
	});

	it("pulls the upstream's commits before anything else goes out", () => {
		expect(at(0, null, upstream(0, 2))?.next).toBe("sync");
		expect(at(0, open, upstream(1, 2))?.sync?.kind).toBe("pullAndPush");
	});

	it("finishes a merged branch, whatever else is left", () => {
		const merged = at(1, { number: 212, state: "merged" }, upstream(1, 0));
		expect(merged?.next).toBe("finish");
		expect(merged?.now).toBe("finish");
		expect(done(merged)).toEqual(["commit", "push", "request", "merge"]);
	});

	it("treats a closed request as none", () => {
		expect(at(0, { number: 9, state: "closed" })?.next).toBe("request");
	});

	it("has no stage on the default branch, detached or mid-operation", () => {
		expect(at(0, null, { base: null })).toBeUndefined();
		expect(at(0, null, { branch: null })).toBeUndefined();
		expect(
			at(0, null, {
				operation: {
					kind: "merge",
					step: null,
					total: null,
					commit: null,
					subject: null,
				},
			}),
		).toBeUndefined();
	});
});

describe("commitLabel", () => {
	it("says what the commit takes: the staged files, or every change", () => {
		expect(commitLabel(2, 2)).toBe("Commit 2 files");
		expect(commitLabel(1, 4)).toBe("Commit 1 staged file");
		expect(commitLabel(2, 4)).toBe("Commit 2 staged files");
		expect(commitLabel(0, 4)).toBe("Stage and commit 4 files");
		expect(commitLabel(0, 1)).toBe("Stage and commit 1 file");
		expect(commitLabel(0, 0)).toBe("Commit");
	});
});
