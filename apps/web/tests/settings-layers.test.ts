import { coreSettings, type SettingsState } from "@yaa/contracts/settings";
import { describe, expect, it } from "vitest";
import {
	corePages,
	coreSettingsSections,
	describeValue,
	detailLayers,
	layerBelow,
	narrowerScope,
	pagesReach,
	placeOf,
	scopeAt,
	scopeLayer,
	withChange,
} from "../settings.ts";

const state: SettingsState = {
	dir: "/config",
	values: { "appearance.textSize": 100 },
	problems: [],
	set: [],
	projects: {},
	worktrees: { w: { values: { "appearance.textSize": 110 }, problems: [] } },
};
const place = {
	project: { id: "p", name: "shop" },
	worktree: { id: "w", branch: "fix-paging" },
};

describe("the settings screen's scope", () => {
	it("is at the project and worktree as far as it reaches, and writes their file", () => {
		expect(scopeAt("app", place)).toEqual({});
		expect(scopeAt("project", place)).toEqual({ project: "p" });
		expect(scopeAt("worktree", place)).toEqual({ project: "p", worktree: "w" });
		expect(scopeLayer("app", place)).toBeUndefined();
		expect(scopeLayer("worktree", place)).toEqual({
			kind: "worktree",
			id: "w",
		});
	});

	it("finds the open worktree's project", () => {
		const projects = [
			{
				id: "p",
				name: "shop",
				path: "/shop",
				defaultBranch: "main",
				worktrees: [
					{
						id: "w",
						branch: "fix-paging",
						path: "/w",
						index: 1,
						archived: false,
					},
				],
			},
		];
		expect(placeOf(projects, "w")).toEqual(place);
		expect(placeOf(projects, undefined)).toEqual({
			project: undefined,
			worktree: undefined,
		});
	});

	it("shows a change before core has written it, or a value taken out", () => {
		const set = withChange(state, {
			key: "appearance.textSize",
			value: 120,
			layer: { kind: "project", id: "p" },
		});
		expect(set.projects["p"]?.values).toEqual({ "appearance.textSize": 120 });
		const taken = withChange(state, {
			key: "appearance.textSize",
			value: undefined,
			layer: { kind: "worktree", id: "w" },
		});
		expect(taken.worktrees["w"]?.values).toEqual({});
		expect(
			withChange(state, { key: "appearance.textSize", value: 90 }).set,
		).toEqual(["appearance.textSize"]);
	});

	it("lists each layer from the scope down, with its file and the one in use", () => {
		const rows = detailLayers({
			scope: "worktree",
			place,
			dir: "/config",
			values: { worktree: { value: 110 }, project: undefined, app: undefined },
			fallback: 100,
			origin: "worktree",
			reach: "worktree",
		});
		expect(
			rows.map(({ layer, where, inUse }) => [layer, where, inUse]),
		).toEqual([
			["worktree", "/config/worktrees/w.json", true],
			["project", "/config/projects/p.json", false],
			["app", "/config/settings.json", false],
			["default", "Built into yaa", false],
		]);
		expect(layerBelow(rows)?.layer).toBe("default");
		expect(
			layerBelow(
				detailLayers({
					scope: "worktree",
					place,
					dir: "/config",
					values: {
						worktree: { value: 110 },
						project: undefined,
						app: { value: 90 },
					},
					fallback: 100,
					origin: "worktree",
					reach: "worktree",
				}),
			)?.layer,
		).toBe("app");
		expect(
			detailLayers({
				scope: "worktree",
				place,
				dir: "/config",
				values: { worktree: undefined, project: undefined, app: undefined },
				fallback: false,
				origin: "default",
				reach: "app",
			}).map(({ layer }) => layer),
		).toEqual(["app", "default"]);
	});

	it("offers on each page only the scopes its settings reach", () => {
		const pages = corePages(coreSettingsSections, coreSettings);
		const reach = (id: string) =>
			pagesReach(pages.filter((page) => page.id === id));
		expect(reach("keyboard")).toBe("app");
		expect(reach("connectors")).toBe("app");
		expect(reach("notifications")).toBe("project");
		expect(reach("agents")).toBe("worktree");
		expect(narrowerScope("worktree", reach("notifications"))).toBe("project");
		expect(narrowerScope("app", reach("agents"))).toBe("app");
	});

	it("says a value in a few words", () => {
		const name = () => "Rosé Pine";
		const page = corePages(coreSettingsSections, coreSettings);
		const spec = (key: string) =>
			page
				.flatMap(({ groups }) => groups)
				.flatMap(({ settings }) => settings)
				.find((setting) => setting.key === key)?.spec;
		const of = (key: string, value: unknown) => {
			const found = spec(key);
			return found === undefined
				? undefined
				: describeValue(found, value, name);
		};
		expect(of("notifications.checks", true)).toBe("On");
		expect(of("appearance.theme", "rose-pine")).toBe("Rosé Pine");
		expect(of("appearance.textSize", 110)).toBe("110 %");
		expect(of("generate.issueModel", null)).toBe("None");
	});
});
