import { describe, expect, it } from "vitest";
import { linkText, parseLink, type YaaLink } from "../links.ts";

describe("yaa links", () => {
	const links: [string, YaaLink][] = [
		["worktree/w1", { kind: "worktree", worktree: "w1" }],
		[
			"worktree/w1/workflows.run",
			{ kind: "worktree", worktree: "w1", panel: "workflows.run" },
		],
		["project/p%201", { kind: "project", project: "p 1" }],
		[
			"section/workflows/run/r1",
			{ kind: "section", section: "workflows", path: "run/r1" },
		],
		["section/knowledge", { kind: "section", section: "knowledge", path: "" }],
	];

	it.each(links)("reads %s and writes it again", (text, link) => {
		expect(parseLink(text)).toEqual(link);
		expect(linkText(link)).toBe(text);
	});

	it("takes the OS scheme", () => {
		expect(parseLink("yaa-open://worktree/w1")).toEqual({
			kind: "worktree",
			worktree: "w1",
		});
	});

	it.each([
		"",
		"worktree",
		"worktree/",
		"worktree/w1/panel/more",
		"project/p1/more",
		"settings/x",
		"yaa://worktree/w1",
		"project/%E0%A4%A",
	])("names nothing with %j", (text) => {
		expect(parseLink(text)).toBeUndefined();
	});
});
