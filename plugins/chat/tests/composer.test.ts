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
	const context = { mcpServers: ["github", "jira"], skills: ["review"] };

	it("says the percentage only once the context is nearly full", () => {
		const at = (used: number) =>
			contextSummary({ context: undefined, usage: { used, size: 100 } })?.shown;
		expect(at(79)).toBeUndefined();
		expect(at(80)).toBe("80%");
	});

	it("tells what is loaded, also before any usage", () => {
		expect(contextSummary({ context, usage: undefined })).toEqual({
			percent: 0,
			shown: undefined,
			detail: "2 MCP servers loaded\n1 skill loaded",
		});
	});

	it("is nothing when there is nothing to tell", () => {
		expect(
			contextSummary({ context: undefined, usage: undefined }),
		).toBeUndefined();
	});
});
