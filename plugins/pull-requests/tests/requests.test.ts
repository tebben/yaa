import { describe, expect, it } from "vitest";
import { matchesRequest, requestSummary } from "../requests.ts";

const request = {
	number: 212,
	title: "Parse nested blocks",
	author: "Ann",
	sourceBranch: "feat/parser",
};

describe("matchesRequest", () => {
	it("matches everything for an empty filter", () => {
		expect(matchesRequest(request, "  ")).toBe(true);
	});

	it("matches the number, title, author and branch without case", () => {
		expect(matchesRequest(request, "#212")).toBe(true);
		expect(matchesRequest(request, "NESTED")).toBe(true);
		expect(matchesRequest(request, "ann")).toBe(true);
		expect(matchesRequest(request, "feat/par")).toBe(true);
		expect(matchesRequest(request, "other")).toBe(false);
	});
});

describe("requestSummary", () => {
	const job = (id: string, status: "passed" | "failed") => ({
		id,
		name: id,
		status,
		hasLog: false,
	});

	it("names the request, its state and its checks, or why there is none", () => {
		expect(requestSummary(undefined, false, "pull request")).toBeUndefined();
		expect(requestSummary(null, true, "pull request")).toBe(
			"No commits to request yet",
		);
		expect(requestSummary(null, false, "merge request")).toBe(
			"No merge request yet",
		);
		expect(
			requestSummary({ number: 362, state: "draft", checks: [] }, false, ""),
		).toBe("#362 Draft");
		expect(
			requestSummary(
				{
					number: 12,
					state: "open",
					checks: [job("a", "passed"), job("b", "failed")],
				},
				false,
				"",
			),
		).toBe("#12 Open · checks 1 failed");
	});
});
