import { describe, expect, it } from "vitest";
import {
	type LayeredToggles,
	NO_TOGGLES,
	type ProviderDiscovery,
} from "../agent-context.ts";
import {
	agentLoads,
	type ListedProvider,
	rowNotes,
	toggleList,
} from "../context-rows.ts";
import type { DiscoveredItem } from "../providers.ts";

const providers: ListedProvider[] = [
	{ id: "a", title: "A", capabilities: ["discovery", "skill-toggling"] },
	{ id: "b", title: "B", capabilities: ["discovery"] },
	{
		id: "p",
		title: "P",
		capabilities: ["discovery", "mcp-toggling", "mcp-tool-hiding"],
	},
];

const item = (name: string, active = true): DiscoveredItem => ({
	name,
	level: "user",
	source: `/items/${name}`,
	active,
	description: "Twelve chars",
});

const finds = (
	provider: string,
	skills: DiscoveredItem[],
	mcpServers: DiscoveredItem[] = [],
): ProviderDiscovery => ({
	provider,
	found: true,
	discovery: { mcpServers, skills },
});

const toggles = (set: Partial<LayeredToggles>): LayeredToggles => ({
	app: NO_TOGGLES,
	project: NO_TOGGLES,
	worktree: NO_TOGGLES,
	...set,
});

const off = (name: string) => ({
	...NO_TOGGLES,
	skills: { items: { [name]: false } },
});

describe("toggleList", () => {
	it("merges providers by name and says what each does with it off", () => {
		const list = toggleList(
			"skills",
			[finds("a", [item("review")]), finds("b", [item("review")])],
			providers,
			toggles({ worktree: off("review") }),
			"worktree",
		);

		expect(list.rows).toHaveLength(1);
		const [row] = list.rows;
		expect(row).toMatchObject({
			agents: [
				{ title: "A", result: "leaves-out" },
				{ title: "B", result: "loads-anyway" },
			],
			enabled: false,
			from: "worktree",
			setHere: true,
			switchable: true,
		});
		expect(list.on).toBe(1);
		expect(row && agentLoads(row, "A")).toBe(false);
		expect(row && agentLoads(row, "B")).toBe(true);
	});

	it("counts for one agent when asked", () => {
		const list = toggleList(
			"skills",
			[finds("a", [item("review")]), finds("b", [item("review")])],
			providers,
			toggles({ worktree: off("review") }),
			"worktree",
			"A",
		);

		expect(list.on).toBe(0);
		expect(list.tokens).toBe(0);
	});

	it("says which agents only hide a server's tools", () => {
		const list = toggleList(
			"mcpServers",
			[finds("p", [], [item("github")])],
			providers,
			toggles({}),
			"worktree",
		);

		expect(list.rows[0]?.agents).toEqual([
			{ title: "P", result: "hides-tools" },
		]);
		expect(list.tokens).toBeUndefined();
	});

	it("offers no switch where no agent can honor it", () => {
		const list = toggleList(
			"skills",
			[finds("b", [item("review")])],
			providers,
			toggles({}),
			"worktree",
		);

		expect(list.rows[0]?.switchable).toBe(false);
		expect(list.rows[0] && rowNotes(list.rows[0]).keptBy).toEqual(["B"]);
	});

	it("shows a layer without the more specific ones, and who overrules it", () => {
		const list = toggleList(
			"skills",
			[finds("a", [item("review")])],
			providers,
			toggles({ worktree: off("review") }),
			"project",
		);

		expect(list.rows[0]).toMatchObject({
			enabled: true,
			from: undefined,
			setHere: false,
			overriddenBy: "worktree",
		});
		expect(list.setHere).toBe(false);
	});

	it("does not count what the agent's own configuration leaves out", () => {
		const list = toggleList(
			"skills",
			[finds("a", [item("review", false), item("release")])],
			providers,
			toggles({}),
			"worktree",
		);

		expect(list.rows.map(({ name }) => name)).toEqual(["release", "review"]);
		expect(list.rows[1] && rowNotes(list.rows[1]).offIn).toEqual(["A"]);
		expect(list.on).toBe(1);
		// "release" and "Twelve chars": 19 characters, about 5 tokens.
		expect(list.tokens).toBe(5);
	});
});
