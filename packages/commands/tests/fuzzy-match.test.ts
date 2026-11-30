import { describe, expect, it } from "vitest";
import { fuzzyFind, fuzzyMatch, matchPaths } from "../fuzzy-match.ts";

const commands = [
	{ title: "Toggle left menu", category: "View" },
	{ title: "Close panel", category: "Panel" },
	{ title: "Focus panel left", category: "Panel" },
	{ title: "Reset layout", category: "Layout" },
];
const titles = (query: string) =>
	fuzzyMatch(
		query,
		commands,
		(command) => `${command.category} ${command.title}`,
	).map((command) => command.title);

describe("fuzzyMatch", () => {
	it("keeps every command in order for an empty query", () => {
		expect(titles(" ")).toHaveLength(4);
	});

	it("matches characters in order, ignoring case and spaces", () => {
		expect(titles("RESET lay")).toEqual(["Reset layout"]);
		expect(titles("tlm")).toEqual(["Toggle left menu"]);
		expect(titles("xyz")).toEqual([]);
	});

	it("ranks runs and word starts before scattered matches", () => {
		expect(titles("left")).toEqual(["Toggle left menu", "Focus panel left"]);
		expect(titles("panel le")[0]).toBe("Focus panel left");
	});

	it("matches the whole label, the category too", () => {
		expect(titles("layout")).toEqual(["Reset layout"]);
	});
});

describe("fuzzyFind", () => {
	it("scores 0 for an empty query and undefined for no match", () => {
		expect(fuzzyFind("", "anything")?.score).toBe(0);
		expect(fuzzyFind("zz", "geo-viewer")).toBeUndefined();
	});

	it("marks the best places, not the first ones", () => {
		expect(fuzzyFind("set", "reset settings")?.positions).toEqual([6, 7, 8]);
		expect(fuzzyFind("fp", "filePanel")?.positions).toEqual([0, 4]);
	});
});

describe("matchPaths", () => {
	const paths = (query: string, files: string[]) =>
		matchPaths(query, files, (path) => path).map(({ item }) => item);

	it("ranks what the name says before what the folders say", () => {
		const best = [
			"docs/plan.md",
			"docs/planning.md",
			"src/the-plan.ts",
			"plans/index.ts",
			"lib/panel-annotations.ts",
			"packages/lib/annotations.ts",
		];
		expect(paths("plan", best.toReversed())).toEqual(best);
	});

	it("puts the shorter of two equal paths first", () => {
		expect(paths("tree", ["a/b/tree.ts", "a/tree.ts"])).toEqual([
			"a/tree.ts",
			"a/b/tree.ts",
		]);
	});

	it("marks the matched characters in the path", () => {
		const [first] = matchPaths("plan", ["plans/plan.md"], (path) => path);
		expect(first?.positions).toEqual([6, 7, 8, 9]);
	});

	it("keeps every path in order for an empty query", () => {
		expect(paths(" ", ["b", "a"])).toEqual(["b", "a"]);
	});
});
