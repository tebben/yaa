import { describe, expect, it } from "vitest";
import { modelName } from "../model-name.ts";

describe("modelName", () => {
	it("says an id as a person does", () => {
		expect(modelName("claude-haiku-5-5")).toBe("Haiku 5.5");
		expect(modelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
		expect(modelName("claude-opus-5")).toBe("Opus 5");
		expect(modelName("gpt-6.2-sol")).toBe("gpt-6.2-sol");
	});
});
