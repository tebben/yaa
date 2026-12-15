import { describe, expect, it } from "vitest";
import { isNewer, updateTo } from "../settings.ts";

describe("isNewer", () => {
	it("compares versions by their numbers from the left", () => {
		expect(isNewer("1.0.80", "1.0.72")).toBe(true);
		expect(isNewer("2.1.10", "2.1.9")).toBe(true);
		expect(isNewer("1.0.72", "1.0.72")).toBe(false);
		expect(isNewer("1.0", "1.0.1")).toBe(false);
	});
});

describe("updateTo", () => {
	const report = {
		state: "connected" as const,
		version: "1.0.72",
		models: [],
	};
	it("offers the latest version only when it is newer than the installed one", () => {
		expect(updateTo(report, { state: "found", version: "1.0.80" })).toBe(
			"1.0.80",
		);
		expect(
			updateTo(report, { state: "found", version: "1.0.72" }),
		).toBeUndefined();
		expect(
			updateTo(report, { state: "failed", problem: "offline" }),
		).toBeUndefined();
		expect(
			updateTo(
				{ state: "missing", problem: "No" },
				{ state: "found", version: "2" },
			),
		).toBeUndefined();
	});
});
