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
		{ id: "w0", branch: "main", path: "/demo", index: 0, settled: false },
		{ id: "w1", branch: "feat", path: "/w1", index: 1, settled: false },
		{ id: "w2", branch: "old", path: "/w2", index: 2, settled: true },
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

	it("leaves out the main checkout, settled worktrees and open requests", () => {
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
			merged,
		});
		return { run, markDone, merged };
	};

	it("marks done and announces a request merged while watching, once", async () => {
		const { run, markDone, merged } = watch();
		await run(event([request(7, "open", "feat")]));
		await run(event([request(7, "merged", "feat")]));
		await run(event([request(7, "merged", "feat")]));
		const request7 = { worktree: "w1", number: 7, title: "Request 7" };
		expect(markDone).toHaveBeenCalledExactlyOnceWith(request7);
		expect(merged).toHaveBeenCalledExactlyOnceWith(request7);
	});

	it("marks done without announcing a request merged before it was seen", async () => {
		const { run, markDone, merged } = watch();
		await run(event([request(7, "merged", "feat")]));
		expect(markDone).toHaveBeenCalledExactlyOnceWith({
			worktree: "w1",
			number: 7,
			title: "Request 7",
		});
		expect(merged).not.toHaveBeenCalled();
	});

	it("ignores other resources and other repositories", async () => {
		const { run, markDone } = watch();
		await run({
			...event([request(7, "merged", "feat")]),
			resource: "request",
		});
		await run({
			...event([request(7, "merged", "feat")]),
			repository: "other/repo",
		});
		expect(markDone).not.toHaveBeenCalled();
	});
});
