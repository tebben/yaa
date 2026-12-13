import { appEvent, appEventType, nameOf } from "@yaa/contracts/app-events";
import type { Project } from "@yaa/contracts/projects";
import type { ChangeRequest, CheckStatus } from "@yaa/contracts/source-control";
import { describe, expect, it, vi } from "vitest";
import { createEventBus, noRequestsSeen, requestEvents } from "../events.ts";

const project: Project = {
	id: "p",
	name: "demo",
	path: "/demo",
	defaultBranch: "main",
	worktrees: [
		{ id: "w0", branch: "main", path: "/demo", index: 0, archived: false },
		{ id: "w1", branch: "feat", path: "/w1", index: 1, archived: false },
	],
};

const request = (
	number: number,
	statuses: CheckStatus[],
	createdAt = 10,
): ChangeRequest => ({
	number,
	title: `Request ${number}`,
	description: "",
	state: "open",
	url: `https://x/${number}`,
	author: "a",
	sourceBranch: "feat",
	targetBranch: "main",
	fetchRef: `pull/${number}/head`,
	headSha: "a",
	reviewState: "none",
	mergeability: "mergeable",
	canMerge: true,
	checks: statuses.map((status) => ({
		id: status,
		name: status,
		status,
		hasLog: false,
	})),
	createdAt,
	updatedAt: createdAt,
});

describe("app events", () => {
	it("lists every event type of core's; a plugin's goes by its name", () => {
		expect(appEventType.options).toEqual(
			appEvent.options
				.map((option) => option.shape.type.value)
				.filter((type) => type !== "plugin"),
		);
		expect(
			nameOf({
				type: "plugin",
				plugin: "hello",
				name: "hello.greeted",
				project: null,
				data: {},
			}),
		).toBe("hello.greeted");
	});
});

describe("event bus", () => {
	it("keeps the latest events, newest first, with what each led to", async () => {
		const changed = vi.fn();
		const bus = createEventBus({ changed, failed: vi.fn(), limit: 2 });
		bus.subscribe((event) =>
			event.type === "issue.assigned"
				? [
						{
							workflow: "w",
							name: "W",
							project: event.project,
							run: "r1",
							skipped: null,
						},
					]
				: [],
		);
		const issue = { tracker: "t", key: "#1", title: "One", url: "" };
		bus.publish({ type: "issue.assigned", project: "p", issue });
		bus.publish({ type: "issue.assigned", project: "q", issue });
		bus.publish({
			type: "kb.source.synced",
			project: null,
			space: "work",
			source: 1,
			queued: 0,
		});
		await new Promise((resolve) => setTimeout(resolve, 0));
		const recent = bus.recent();
		expect(recent.map(({ id }) => id)).toEqual([3, 2]);
		expect(recent[1]?.outcomes).toEqual([
			{ workflow: "w", name: "W", project: "q", run: "r1", skipped: null },
		]);
		expect(changed).toHaveBeenCalled();
	});

	it("reports a subscriber that fails, and goes on", async () => {
		const failed = vi.fn();
		const bus = createEventBus({ changed: vi.fn(), failed });
		bus.subscribe(() => {
			throw new Error("boom");
		});
		bus.publish({
			type: "kb.source.synced",
			project: null,
			space: "work",
			source: 1,
			queued: 0,
		});
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(failed).toHaveBeenCalledOnce();
	});
});

describe("request events", () => {
	it("only remembers on the first list, then sees a new request and its checks finish", () => {
		const first = requestEvents(
			noRequestsSeen(),
			project,
			[request(6, ["running"], 1)],
			5,
		);
		expect(first.events).toEqual([]);
		const opened = requestEvents(
			first.seen,
			project,
			[request(6, ["passed"], 1), request(7, ["running"])],
			20,
		);
		expect(opened.events).toEqual([
			{
				type: "change.opened",
				project: "p",
				worktree: "w1",
				issue: null,
				number: 7,
				title: "Request 7",
				url: "https://x/7",
			},
		]);
		const finished = requestEvents(
			opened.seen,
			project,
			[request(7, ["failed", "passed"])],
			30,
		);
		expect(finished.events).toEqual([
			{
				type: "checks.finished",
				project: "p",
				worktree: "w1",
				issue: null,
				number: 7,
				passed: false,
			},
		]);
	});

	it("does not call a request made before yaa listed the project opened", () => {
		const first = requestEvents(noRequestsSeen(), project, [], 50);
		const later = requestEvents(first.seen, project, [request(3, [], 10)], 60);
		expect(later.events).toEqual([]);
	});
});
