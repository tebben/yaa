import type { RequestUsage } from "@yaa/contracts/providers";
import { describe, expect, it } from "vitest";
import { usageByModel } from "../usage.ts";

const report = { inputHoldsCache: true, cumulative: false };
const request = (
	model: string,
	tokens: Partial<RequestUsage["tokens"]> = {},
): RequestUsage => ({
	at: 1,
	model,
	tokens: {
		input: 115,
		output: 20,
		total: 135,
		thought: 8,
		cacheRead: 100,
		cacheWrite: 5,
		...tokens,
	},
});

describe("usageByModel", () => {
	it("sums the requests of each model, the models in the order they first served", () => {
		expect(
			usageByModel(
				[request("opus"), request("sonnet"), request("opus")],
				report,
			),
		).toEqual([
			{
				model: "opus",
				tokens: {
					input: 20,
					output: 24,
					reasoning: 16,
					cacheRead: 200,
					cacheWrite: 10,
				},
			},
			{
				model: "sonnet",
				tokens: {
					input: 10,
					output: 12,
					reasoning: 8,
					cacheRead: 100,
					cacheWrite: 5,
				},
			},
		]);
	});

	it("leaves reasoning unreported until a request reports it", () => {
		const without = { thought: undefined };
		const [none] = usageByModel(
			[request("a", without), request("a", without)],
			report,
		);
		expect(none?.tokens.reasoning).toBeNull();
		const [some] = usageByModel(
			[request("a", without), request("a", { thought: 3 })],
			report,
		);
		expect(some?.tokens.reasoning).toBe(3);
	});

	it("counts no tokens for a request short of its own parts", () => {
		expect(
			usageByModel(
				[request("a", { cacheRead: 500 }), request("b")],
				report,
			).map(({ model }) => model),
		).toEqual(["b"]);
	});

	it("has no models for no requests", () => {
		expect(usageByModel([], report)).toEqual([]);
	});
});
