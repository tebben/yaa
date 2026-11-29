import { describe, expect, it } from "vitest";
import { modelOptions } from "../settings.ts";

const agents = [
	{
		id: "claude",
		title: "Claude Code",
		report: {
			state: "connected" as const,
			version: "1",
			models: [{ value: "haiku", label: "Haiku" }],
		},
	},
	{ id: "copilot", title: "Copilot", report: undefined },
];

describe("modelOptions", () => {
	it("offers each connected agent's models and gives back the picked one", () => {
		const { value, options, choose } = modelOptions(agents, null);
		expect(value).toBe("");
		expect(options.map(({ label }) => label)).toEqual(["Claude Code · Haiku"]);
		expect(choose(options[0]?.value ?? "")).toEqual({
			provider: "claude",
			model: "haiku",
		});
	});

	it("lists a chosen model that no connected agent offers", () => {
		const chosen = { provider: "copilot", model: "mini" };
		const { value, options, choose } = modelOptions(agents, chosen);
		expect(options.at(-1)?.label).toBe("copilot · mini");
		expect(choose(value)).toEqual(chosen);
	});
});
