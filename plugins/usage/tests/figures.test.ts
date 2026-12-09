import { describe, expect, it } from "vitest";
import {
	cacheHit,
	formatCost,
	formatCount,
	formatTime,
	outputTokens,
	totalTokens,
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
	const tokens = {
		input: 10_000,
		output: 2400,
		reasoning: null,
		cacheRead: 1_100_000,
		cacheWrite: 5000,
	};
	const told = { agentTime: 60_000, tokens, cost: 1.234, unpriced: false };
	const untold = { agentTime: 5000, tokens: null, cost: null, unpriced: false };
	const unpriced = { ...told, cost: null, unpriced: true };

	it("adds up time, cost and the tokens that were reported", () => {
		expect(totalUsage([told, untold, told])).toEqual({
			agentTime: 125_000,
			tokens: {
				input: 20_000,
				output: 4800,
				reasoning: null,
				cacheRead: 2_200_000,
				cacheWrite: 10_000,
			},
			cost: 2.468,
			unpriced: false,
		});
		expect(totalUsage([untold]).tokens).toBeNull();
		expect(totalUsage([untold]).cost).toBeNull();
	});

	it("adds reasoning only where it is told apart", () => {
		const thinking = { ...told, tokens: { ...tokens, reasoning: 300 } };
		expect(totalUsage([told, thinking]).tokens?.reasoning).toBe(300);
		expect(totalUsage([told, told]).tokens?.reasoning).toBeNull();
	});

	it("totals every bucket, cache included, and says the share of input from cache", () => {
		expect(totalTokens({ ...tokens, reasoning: 100 })).toBe(1_117_500);
		expect(outputTokens(tokens)).toBe(2400);
		expect(outputTokens({ ...tokens, reasoning: 100 })).toBe(2500);
		expect(cacheHit(tokens)).toBeCloseTo(1_100_000 / 1_115_000);
		expect(cacheHit({ ...tokens, input: 0, cacheRead: 0, cacheWrite: 0 })).toBe(
			undefined,
		);
	});

	it("leaves unpriced models out of the cost and stars the figure", () => {
		const mixed = totalUsage([told, unpriced]);
		expect(mixed).toMatchObject({ cost: 1.234, unpriced: true });
		expect(formatCost(mixed)).toBe("$1.23 *");
		expect(formatCost(totalUsage([unpriced]))).toBe("— *");
		expect(formatCost(totalUsage([told]))).toBe("$1.23");
		expect(formatCost(untold)).toBe("—");
	});

	it("sums up the buckets as one total, and details them apart", () => {
		expect(usageSummary(told)).toBe("1.1M tokens · 1m 0s");
		expect(usageDetail(told)).toBe(
			"10K in · 2.4K out · 1.1M cache read · 5K cache write · $1.23 · 1m 0s",
		);
		expect(usageDetail(untold)).toBe("5s");
	});
});
