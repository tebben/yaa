import { afterEach, describe, expect, it, vi } from "vitest";
import { createScriptedStore } from "../scripted.ts";

const repo = {
	host: "demo.local",
	owner: "demo",
	name: "parser-playground",
	fullPath: "demo/parser-playground",
	remoteUrl: "/demo/origin.git",
};

describe("fake-connector scripted store", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("progresses CI jobs from queued/running to passed/failed and exposes logs and review comments", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(10_000);
		const store = createScriptedStore();

		const initial = await store["sc.getRequest"]({ repo, branch: "search" });
		expect(initial.request?.number).toBe(12);
		expect(initial.request?.checks.map((c) => c.status)).toEqual([
			"running",
			"queued",
			"queued",
		]);

		await vi.advanceTimersByTimeAsync(1600);
		const mid = await store["sc.getRequest"]({ repo, number: 12 });
		expect(mid.request?.checks.map((c) => c.status)).toEqual([
			"passed",
			"running",
			"running",
		]);

		await vi.advanceTimersByTimeAsync(1600);
		const done = await store["sc.getRequest"]({ repo, number: 12 });
		expect(done.request?.checks.map((c) => c.status)).toEqual([
			"passed",
			"passed",
			"failed",
		]);
		expect(done.request?.checks[2]?.hasLog).toBe(true);

		const log = await store["sc.getJobLog"]({
			repo,
			number: 12,
			jobId: "12-unit",
		});
		expect(log.log).toContain("AssertionError");

		const comments = await store["sc.getReviewComments"]({ repo, number: 12 });
		expect(comments.comments).toHaveLength(2);
		expect(comments.comments[0]?.path).toBe("src/lib/search.ts");
	});

	it("gives a request the head of its pushed branch, read again on merge", async () => {
		let pushed = "a".repeat(40);
		const headOf = vi.fn(async () => pushed);
		const store = createScriptedStore(Date.now, headOf);
		const created = await store["sc.createRequest"]({
			repo,
			title: "Theme",
			description: "",
			sourceBranch: "theme",
			targetBranch: "main",
			draft: false,
		});
		expect(created.request.headSha).toBe(pushed);
		expect(headOf).toHaveBeenCalledWith("/demo/origin.git", "theme");
		pushed = "b".repeat(40);
		await store["sc.mergeRequest"]({
			repo,
			number: created.request.number,
			method: "squash",
			headSha: created.request.headSha,
		});
		const merged = await store["sc.getRequest"]({
			repo,
			number: created.request.number,
		});
		expect(merged.request?.headSha).toBe(pushed);
	});

	it("creates draft/open PRs, marks ready, merges, and resolves/mutates issues", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(10_000);
		const store = createScriptedStore();

		const created = await store["sc.createRequest"]({
			repo,
			title: "Theme tweaks",
			description: "Closes DEMO-4",
			sourceBranch: "theme",
			targetBranch: "main",
			draft: true,
		});
		expect(created.request.state).toBe("draft");
		expect(created.request.checks.map((c) => c.status)).toEqual([
			"running",
			"queued",
			"queued",
		]);

		await vi.advanceTimersByTimeAsync(3100);
		const ready = await store["sc.markReady"]({
			repo,
			number: created.request.number,
		});
		expect(ready.request.state).toBe("open");
		expect(ready.request.checks.every((c) => c.status === "passed")).toBe(true);

		expect(
			await store["sc.mergeRequest"]({
				repo,
				number: created.request.number,
				method: "squash",
			}),
		).toEqual({ merged: true });

		expect(await store["issues.resolveId"]({ input: "1", prefix: "" })).toEqual(
			{ key: "DEMO-1" },
		);
		const listed = await store["issues.list"]({
			repo,
			state: "open",
			query: "search",
		});
		expect(listed.issues.map((i) => i.key)).toEqual(["DEMO-1"]);
		expect(listed.counts).toEqual({ open: 3, closed: 1 });

		const commented = await store["issues.comment"]({
			repo,
			key: "DEMO-1",
			body: "Fixed!",
		});
		expect(commented.comment.body).toBe("Fixed!");

		const closed = await store["issues.setState"]({
			repo,
			key: "DEMO-1",
			state: "closed",
		});
		expect(closed.issue.state).toBe("closed");

		const assigned = await store["issues.assign"]({
			repo,
			key: "DEMO-1",
			assignee: "ann",
		});
		expect(assigned.issue.assignee).toBe("ann");

		const edited = await store["issues.edit"]({
			repo,
			key: "DEMO-1",
			title: "Updated title",
			description: "Updated body",
		});
		expect(edited.issue.title).toBe("Updated title");

		const labelled = await store["issues.setLabels"]({
			repo,
			key: "DEMO-1",
			labels: ["bug"],
		});
		expect(labelled.issue.labels).toEqual(["bug"]);
	});
});

describe("publishing a review", () => {
	it("posts comments as the signed-in user and refuses approving one's own", async () => {
		const store = createScriptedStore(() => 1000);
		const comments = [
			{ path: "a.ts", side: "new", startLine: 1, endLine: 1, body: "x" },
		] as const;
		expect(() =>
			store["sc.submitReview"]({
				repo,
				number: 12,
				headSha: "h",
				outcome: "approve",
				body: "",
				comments: [...comments],
			}),
		).toThrow("your own");
		const { url } = await store["sc.submitReview"]({
			repo,
			number: 11,
			headSha: "h",
			outcome: "approve",
			body: "Fine",
			comments: [...comments],
		});
		expect(url).toContain("/pull/11#pullrequestreview-");
		const { comments: posted } = await store["sc.getReviewComments"]({
			repo,
			number: 11,
		});
		expect(posted).toMatchObject([{ author: "demo-user", body: "x" }]);
		const { comment } = await store["sc.replyToThread"]({
			repo,
			number: 11,
			commentId: posted[0]?.id ?? "",
			body: "Thanks",
		});
		expect(comment).toMatchObject({
			threadId: posted[0]?.threadId,
			body: "Thanks",
		});
	});

	it("creates an issue the list and a search on its words then find", async () => {
		const store = createScriptedStore();
		const { issue } = await store["issues.create"]({
			repo,
			title: "Snap the measure tool to edges",
			body: "## Problem\nOnly vertices.",
			labels: ["ux", "not-a-label"],
			assignee: "ann",
			fields: {},
		});
		expect(issue).toMatchObject({
			key: "DEMO-5",
			state: "open",
			labels: ["ux"],
			assignee: "ann",
		});
		const { issues } = await store["issues.list"]({ repo, state: "open" });
		expect(issues.map(({ key }) => key)).toContain("DEMO-5");
		const found = await store["issues.search"]({
			repo,
			values: {},
			query: "measure edges",
		});
		expect(found.issues[0]?.key).toBe("DEMO-5");
	});
});
