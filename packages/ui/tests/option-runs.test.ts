import { describe, expect, it } from "vitest";
import { optionRuns, optionText } from "../index.ts";

describe("optionRuns", () => {
	it("keeps the order and puts each group's options together as they come", () => {
		const options = [
			{ value: "default", label: "Default" },
			{ value: "a", label: "Haiku", group: "Claude Code" },
			{ value: "b", label: "Sonnet", group: "Claude Code" },
			{ value: "c", label: "qwen3:8b", group: "Ollama" },
		];
		expect(optionRuns(options)).toEqual([
			{ group: undefined, options: [options[0]] },
			{ group: "Claude Code", options: [options[1], options[2]] },
			{ group: "Ollama", options: [options[3]] },
		]);
	});
});

describe("optionText", () => {
	it("names the group before the label", () => {
		expect(optionText({ value: "c", label: "qwen3:8b", group: "Ollama" })).toBe(
			"Ollama · qwen3:8b",
		);
		expect(optionText({ value: "off", label: "Off" })).toBe("Off");
	});
});
