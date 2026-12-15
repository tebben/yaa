import { describe, expect, it } from "vitest";
import { contextSummary, pickerButtons } from "../composing.ts";

const buttons = (...categories: string[]) =>
	pickerButtons(categories.map((category) => ({ category }))).map(
		({ picker, effort }) =>
			effort ? `${picker.category}+${effort.category}` : picker.category,
	);

describe("pickerButtons", () => {
	it("puts the effort in the model's button", () => {
		expect(buttons("mode", "model", "thought_level")).toEqual([
			"mode",
			"model+thought_level",
		]);
	});

	it("keeps an effort without a model to join on its own", () => {
		expect(buttons("mode", "thought_level")).toEqual(["mode", "thought_level"]);
	});
});

describe("contextSummary", () => {
	it("says the percentage only once the context is nearly full", () => {
		const at = (used: number) =>
			contextSummary({ usage: { used, size: 100 } })?.shown;
		expect(at(79)).toBeUndefined();
		expect(at(80)).toBe("80%");
	});

	it("tells how full, and the cost", () => {
		expect(
			contextSummary({
				usage: {
					used: 2500,
					size: 10000,
					cost: { amount: 0.1234, currency: "USD" },
				},
			}),
		).toEqual({
			percent: 25,
			shown: undefined,
			detail: "25% of the context used\n2,500 of 10,000 tokens\n0.123 USD",
		});
	});

	it("is nothing when there is nothing to tell", () => {
		expect(contextSummary({ usage: undefined })).toBeUndefined();
	});
});
