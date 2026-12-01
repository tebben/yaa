import { describe, expect, it } from "vitest";
import {
	formatCount,
	formatTime,
	totalUsage,
	usageDetail,
	usageSummary,
} from "../figures.ts";

describe("formatting", () => {
	it("says large numbers short, rounding into the next unit", () => {
		expect([0, 950, 1000, 12_440, 999_960, 3_100_000].map(formatCount)).toEqual(
			["0", "950", "1K", "12.4K", "1M", "3.1M"],
		);
	});

	it("says agent time in its two largest units", () => {
		expect(
			[400, 45_000, 312_000, 7_499_000, 3_599_600].map(formatTime),
		).toEqual(["0s", "45s", "5m 12s", "2h 5m", "1h 0m"]);
	});
});

describe("usage totals", () => {
	const tokens = { input: 10_000, cached: 0, output: 2400 };
	const told = { agentTime: 60_000, tokens };
	const untold = { agentTime: 5000, tokens: null };

	it("adds up time and the tokens that were reported", () => {
		expect(totalUsage([told, untold, told])).toEqual({
			agentTime: 125_000,
			tokens: { input: 20_000, cached: 0, output: 4800 },
		});
		expect(totalUsage([untold]).tokens).toBeNull();
	});

	it("sums up input and output, and details all three apart", () => {
		const cached = { ...told, tokens: { ...tokens, cached: 1_100_000 } };
		expect(usageSummary(cached)).toBe("12.4K tokens · 1m 0s");
		expect(usageDetail(cached)).toBe("10K in · 1.1M cached · 2.4K out · 1m 0s");
		expect(usageDetail(untold)).toBe("5s");
	});
});
