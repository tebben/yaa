import type { Project } from "@yaa/contracts/projects";
import {
	type ChangeRequest,
	REQUESTS_RESOURCE,
} from "@yaa/contracts/source-control";
import { describe, expect, it, vi } from "vitest";
import {
	type CacheChangedEvent,
	createMergeWatcher,
	mergedWorktrees,
} from "../connectors.ts";

const project: Project = {
	id: "p",
	name: "demo",
	path: "/demo",
	defaultBranch: "main",
	worktrees: [
		{ id: "w0", branch: "main", path: "/demo", index: 0, archived: false },
		{ id: "w1", branch: "feat", path: "/w1", index: 1, archived: false },
		{ id: "w2", branch: "old", path: "/w2", index: 2, archived: true },
	],
};

const request = (
	number: number,
	state: ChangeRequest["state"],
	sourceBranch: string,
	createdAt = number,
): ChangeRequest => ({
	number,
	title: `Request ${number}`,
	description: "",
	state,
	url: "",
	author: "a",
	sourceBranch,
	targetBranch: "main",
	fetchRef: `pull/${number}/head`,
	headSha: "",
	reviewState: "none",
	mergeability: "mergeable",
	canMerge: true,
	checks: [],
	createdAt,
	updatedAt: createdAt,
});

describe("mergedWorktrees", () => {
	it("names the worktrees whose branch has a merged request", () => {
		expect(mergedWorktrees(project, [request(7, "merged", "feat")])).toEqual([
			{ worktree: "w1", number: 7, title: "Request 7" },
		]);
	});

	it("leaves out the main checkout, archived worktrees and open requests", () => {
		expect(
			mergedWorktrees(project, [
				request(1, "merged", "main"),
				request(2, "merged", "old"),
				request(3, "open", "feat"),
			]),
		).toEqual([]);
	});

	it("goes by the latest request of a branch", () => {
		expect(
			mergedWorktrees(project, [
				request(1, "merged", "feat", 1),
				request(2, "open", "feat", 2),
			]),
		).toEqual([]);
	});
});

describe("createMergeWatcher", () => {
	const event = (requests: ChangeRequest[]): CacheChangedEvent => ({
		connector: "github",
		repository: "o/r",
		resource: REQUESTS_RESOURCE,
		snapshot: { status: "ready", data: { requests } },
	});
	const watch = () => {
		const markDone = vi.fn();
		const record = vi.fn();
		const merged = vi.fn();
		const run = createMergeWatcher({
			projects: () => [project],
			sourceControl: async () => ({
				connector: "github",
				repo: {
					host: "github.com",
					owner: "o",
					name: "r",
					fullPath: "o/r",
					remoteUrl: "",
				},
				terms: {
					singular: "pull request",
					plural: "pull requests",
					short: "PR",
				},
			}),
			markDone,
			record,
			merged,
			listed: () => {},
		});
		return { run, markDone, record, merged };
	};

	it("marks a worktree done once for its merged request", async () => {
		const { run, markDone } = watch();
		await run(event([request(7, "open", "feat")]));
		await run(event([request(7, "merged", "feat")]));
		await run(event([request(7, "merged", "feat")]));
		expect(markDone).toHaveBeenCalledExactlyOnceWith({
			worktree: "w1",
			number: 7,
			title: "Request 7",
		});
	});

	it("keeps each worktree's latest request, archived ones too, not the main checkout's", async () => {
		const { run, record } = watch();
		await run(
			event([
				request(1, "open", "main"),
				request(7, "merged", "feat"),
				request(8, "closed", "old"),
			]),
		);
		expect(record.mock.calls).toEqual([
			["w1", { number: 7, state: "merged", url: "", headSha: "" }],
			["w2", { number: 8, state: "closed", url: "", headSha: "" }],
		]);
	});

	it("has the repository fetched once for each merge, any branch's", async () => {
		const { run, merged } = watch();
		await run(
			event([request(5, "merged", "other"), request(7, "open", "feat")]),
		);
		await run(
			event([request(5, "merged", "other"), request(7, "open", "feat")]),
		);
		expect(merged).toHaveBeenCalledTimes(1);
		await run(
			event([request(5, "merged", "other"), request(7, "merged", "feat")]),
		);
		expect(merged).toHaveBeenCalledTimes(2);
		expect(merged).toHaveBeenLastCalledWith(project);
	});

	it("ignores other resources and other repositories", async () => {
		const { run, markDone, merged } = watch();
		await run({
			...event([request(7, "merged", "feat")]),
			resource: "request",
		});
		await run({
			...event([request(7, "merged", "feat")]),
			repository: "other/repo",
		});
		expect(markDone).not.toHaveBeenCalled();
		expect(merged).not.toHaveBeenCalled();
	});
});
