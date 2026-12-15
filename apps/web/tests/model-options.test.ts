import { describe, expect, it } from "vitest";
import { modelList, modelOptions } from "../settings.ts";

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

const home = {
	id: "home",
	name: "Ollama",
	url: "http://localhost:11434/v1",
	private: false,
	local: true,
	hasKey: false,
};
const work = { ...home, id: "work", name: "Gateway", local: false };

const servers = [
	{
		server: home,
		report: {
			state: "online" as const,
			models: [{ value: "llava", label: "llava" }],
		},
	},
	{
		server: work,
		report: { state: "offline" as const, problem: "No", signIn: false },
	},
];

describe("modelList", () => {
	it("lists the connected agents' models, then the answering servers', and which may read private spaces", () => {
		expect(modelList(agents, servers)).toEqual([
			{
				choice: { provider: "claude", model: "haiku" },
				group: "Claude Code",
				label: "Haiku",
				private: false,
			},
			{
				choice: { server: "home", model: "llava" },
				group: "Ollama",
				label: "llava",
				private: true,
			},
		]);
	});
});

describe("modelOptions", () => {
	const list = modelList(agents, servers);

	it("offers each model and gives back the picked one", () => {
		const { value, options, choose } = modelOptions(list, null, [home]);
		expect(value).toBe("");
		expect(options.map(({ group, label }) => [group, label])).toEqual([
			["Claude Code", "Haiku"],
			["Ollama", "llava"],
		]);
		expect(choose(options[1]?.value ?? "")).toEqual({
			server: "home",
			model: "llava",
		});
	});

	it("lists a chosen model that the list lacks, by its server's name", () => {
		const chosen = { server: "work", model: "gpt" };
		const { value, options, choose } = modelOptions(list, chosen, [home, work]);
		expect(options.at(-1)).toEqual({ value, group: "Gateway", label: "gpt" });
		expect(choose(value)).toEqual(chosen);
		expect(
			modelOptions(list, { provider: "copilot", model: "mini" }, []).options.at(
				-1,
			)?.group,
		).toBe("copilot");
	});
});
