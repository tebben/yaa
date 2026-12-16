import { describe, expect, it } from "vitest";
import { overlaySettings, parseJsonc } from "../cli.ts";

const AGENTS = "/home/me/.agents/skills";

describe("parseJsonc", () => {
	it("reads comments and trailing commas, not inside strings", () => {
		expect(
			parseJsonc(`// managed
{
	/* a */ "url": "https://x//y", // end
	"list": [1, 2,],
}`),
		).toEqual({ url: "https://x//y", list: [1, 2] });
	});
});

describe("overlaySettings", () => {
	it("adds the skills to the user's own, and the shared folder", () => {
		const text = overlaySettings(
			'{ "theme": "dark", "disabledSkills": ["a"] }',
			["b", "a"],
			AGENTS,
		);
		expect(JSON.parse(text)).toEqual({
			theme: "dark",
			disabledSkills: ["a", "b"],
			skillDirectories: [AGENTS],
		});
	});

	it("starts from nothing without a settings file", () => {
		expect(JSON.parse(overlaySettings(undefined, ["b"], AGENTS))).toEqual({
			disabledSkills: ["b"],
			skillDirectories: [AGENTS],
		});
	});

	it("lists the shared folder once", () => {
		const text = overlaySettings(
			JSON.stringify({ skillDirectories: [AGENTS] }),
			[],
			AGENTS,
		);
		expect(JSON.parse(text).skillDirectories).toEqual([AGENTS]);
	});

	it("refuses settings that are not an object", () => {
		expect(() => overlaySettings("[]", [], AGENTS)).toThrow();
	});
});
