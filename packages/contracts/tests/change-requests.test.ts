import { describe, expect, it } from "vitest";
import {
	badgesByBranch,
	type ChecksTone,
	checksHeadline,
	checksShort,
	checksTone,
	fixRequest,
	formatDuration,
	groupChecks,
	localBranch,
	logEnd,
	mergeAnswer,
	mergeBlocker,
	orderChecks,
	requestBadge,
	requestLabel,
	reviewAnswer,
	worktreeBadge,
} from "../change-requests.ts";
import type { ChangeRequest, CheckJob } from "../source-control.ts";

const job = (
	name: string,
	status: CheckJob["status"],
	workflow?: string,
): CheckJob => ({
	id: name,
	name,
	status,
	hasLog: false,
	...(workflow === undefined ? {} : { workflow }),
});

const request = (overrides: Partial<ChangeRequest> = {}): ChangeRequest => ({
	number: 212,
	title: "Parse",
	description: "",
	state: "open",
	url: "",
	author: "a",
	sourceBranch: "feat",
	targetBranch: "main",
	fetchRef: "pull/212/head",
	headSha: "abc1234",
	reviewState: "approved",
	mergeability: "mergeable",
	canMerge: true,
	checks: [job("lint", "passed")],
	createdAt: 1,
	updatedAt: 1,
	...overrides,
});

describe("checks", () => {
	it("tones by the worst job", () => {
		expect(checksTone([])).toBe("none");
		expect(checksTone([job("a", "passed"), job("b", "skipped")])).toBe(
			"passed",
		);
		expect(checksTone([job("a", "passed"), job("b", "queued")])).toBe(
			"running",
		);
		expect(checksTone([job("a", "running"), job("b", "failed")])).toBe(
			"failed",
		);
	});

	it("spells out each state, what needs looking at first", () => {
		expect(checksHeadline([])).toBe("No checks");
		expect(checksHeadline([job("a", "passed"), job("b", "passed")])).toBe(
			"2 passed",
		);
		expect(
			checksHeadline([
				job("a", "skipped"),
				job("b", "passed"),
				job("c", "skipped"),
			]),
		).toBe("1 passed · 2 skipped");
		expect(
			checksHeadline([
				job("a", "passed"),
				job("b", "queued"),
				job("c", "running"),
				job("d", "cancelled"),
			]),
		).toBe("1 running · 1 queued · 1 passed · 1 cancelled");
		expect(
			checksHeadline([
				job("a", "passed"),
				job("b", "failed"),
				job("c", "passed"),
			]),
		).toBe("1 failed · 2 passed");
	});

	it("shortens them for the chip", () => {
		expect(checksShort([])).toBe("");
		expect(checksShort([job("a", "passed"), job("b", "running")])).toBe("1/2");
		expect(checksShort([job("a", "failed"), job("b", "passed")])).toBe(
			"1 failed",
		);
	});

	it("puts failed jobs first and keeps the rest steady by name", () => {
		const ordered = orderChecks([
			job("z", "passed"),
			job("b", "running"),
			job("y", "failed"),
			job("a", "passed"),
			job("c", "queued"),
		]);
		expect(ordered.map(({ name }) => name)).toEqual(["y", "b", "c", "a", "z"]);
	});

	it("groups jobs under their workflow", () => {
		const groups = groupChecks([
			job("t", "passed", "CI"),
			job("d", "failed", "Deploy"),
			job("l", "failed", "CI"),
			job("x", "passed"),
		]);
		// The workflow of the first failed job leads.
		expect(groups.map(({ workflow }) => workflow)).toEqual([
			"Deploy",
			"CI",
			"",
		]);
		expect(groups[1]?.jobs.map(({ name }) => name)).toEqual(["l", "t"]);
	});
});

describe("formatDuration", () => {
	it("keeps to the unit that matters", () => {
		expect(formatDuration(24)).toBe("24s");
		expect(formatDuration(68)).toBe("1m 08s");
		expect(formatDuration(3720)).toBe("1h 02m");
	});
});

describe("answers", () => {
	it("reads the review", () => {
		expect(reviewAnswer(request()).text).toBe("Approved");
		expect(reviewAnswer(request({ reviewState: "pending" })).tone).toBe("wait");
	});

	it("is ready when the host allows the merge", () => {
		expect(mergeBlocker(request())).toBeUndefined();
		expect(mergeAnswer(request())).toEqual({
			tone: "good",
			text: "Ready",
			detail: "No conflicts with main",
		});
	});

	it("names why merging waits, draft first", () => {
		expect(mergeBlocker(request({ state: "draft", canMerge: false }))).toBe(
			"Mark it ready for review first",
		);
		expect(
			mergeBlocker(request({ mergeability: "conflicting", canMerge: false })),
		).toBe("It conflicts with main");
		expect(
			mergeBlocker(request({ canMerge: false, checks: [job("a", "failed")] })),
		).toBe("A check failed");
		expect(
			mergeAnswer(request({ canMerge: false, checks: [job("a", "running")] })),
		).toEqual({ tone: "wait", text: "Waiting for the checks" });
		expect(mergeBlocker(request({ state: "merged", canMerge: false }))).toBe(
			"The request is closed",
		);
	});
});

describe("requestBadge", () => {
	it("shows no checks once merged", () => {
		expect(
			requestBadge(request({ state: "merged", checks: [job("a", "failed")] })),
		).toEqual({ state: "merged", number: 212, checks: "none" });
		expect(requestBadge(request({ checks: [job("a", "failed")] })).checks).toBe(
			"failed",
		);
	});
});

describe("requestLabel", () => {
	it("says the state, and for an open request how its checks stand", () => {
		const badge = (state: "open" | "draft" | "merged", checks: ChecksTone) =>
			({ state, number: 1, checks }) as const;
		expect(requestLabel(badge("merged", "none"))).toBe("merged");
		expect(requestLabel(badge("draft", "running"))).toBe("draft");
		expect(requestLabel(badge("open", "failed"))).toBe("checks failed");
		expect(requestLabel(badge("open", "none"))).toBe("open");
	});
});

describe("badgesByBranch", () => {
	it("takes the latest request of each branch", () => {
		const badges = badgesByBranch([
			request({ number: 1, sourceBranch: "a", state: "closed", createdAt: 1 }),
			request({ number: 2, sourceBranch: "a", state: "open", createdAt: 2 }),
			request({ number: 3, sourceBranch: "b", state: "merged", createdAt: 1 }),
		]);
		expect(badges.get("a")).toEqual({
			state: "open",
			number: 2,
			checks: "passed",
		});
		expect(badges.get("b")?.state).toBe("merged");
		expect(badges.has("c")).toBe(false);
	});
});

describe("worktreeBadge", () => {
	const live = new Map([
		["feat", { state: "open", number: 9, checks: "running" } as const],
	]);
	const kept = { number: 4, state: "merged", url: "", headSha: "" } as const;

	it("takes the host's request, else the one kept, and only the kept one once removed", () => {
		expect(worktreeBadge(live, { branch: "feat", request: kept })?.number).toBe(
			9,
		);
		expect(worktreeBadge(live, { branch: "old", request: kept })).toEqual({
			state: "merged",
			number: 4,
			checks: "none",
		});
		expect(
			worktreeBadge(live, { branch: "feat", request: kept }, true)?.number,
		).toBe(4);
		expect(worktreeBadge(live, { branch: "old" })).toBeUndefined();
	});
});

describe("localBranch", () => {
	it("is the branch itself, or pr-<number> for a fork", () => {
		expect(localBranch(request())).toBe("feat");
		expect(localBranch(request({ sourceRepo: "someone/fork" }))).toBe("pr-212");
	});
});

describe("fixRequest", () => {
	it("keeps the end of a long log, from a whole line", () => {
		const log = `${"x".repeat(30)}\nline two\nline three`;
		expect(logEnd(log, 12)).toBe("[earlier lines cut]\nline three");
		expect(logEnd("short")).toBe("short");
	});

	it("asks for the cause without committing", () => {
		const text = fixRequest(
			request(),
			{ name: "test (node 22)", workflow: "CI", url: "https://ci/1" },
			"expected 3, received 2\n",
			{ singular: "pull request" },
		);
		expect(text).toContain("pull request #212");
		expect(text).toContain("Job: test (node 22) (CI)");
		expect(text).toContain("Commit: abc1234");
		expect(text).toContain("Do not commit, push or re-run");
		expect(text).toMatch(/```\nexpected 3, received 2\n```$/);
	});
});
