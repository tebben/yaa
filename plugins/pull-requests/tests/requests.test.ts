import { describe, expect, it } from "vitest";
import { matchesRequest } from "../requests.ts";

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
