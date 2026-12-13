import { coreSettings } from "@yaa/contracts/settings";
import { themes } from "@yaa/ui/themes";
import { tokenValues } from "@yaa/ui/tokens";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import {
	appearanceVariables,
	corePages,
	coreSettingsSections,
	groupConnectors,
	mixColors,
	searchSettings,
	themeChoicesOf,
	themeKey,
	themeOptions,
} from "../settings.ts";

const defaults = z.object(coreSettings).parse({});
const pages = corePages(coreSettingsSections, coreSettings);

describe("appearanceVariables", () => {
	it("gives the theme's own tokens for the defaults", () => {
		const variables = appearanceVariables(defaults, themes.yaa);
		const tokens = new Map(Object.entries(tokenValues));
		for (const [name, value] of Object.entries(variables)) {
			if (tokens.has(name)) expect(value, name).toBe(tokens.get(name));
		}
		expect(variables["dock-separator"]).toBe("transparent");
		expect(variables["dock-inactive-opacity"]).toBe("1");
		expect(variables["color-accent"]).toBeUndefined();
		expect(variables["font-sans"]).toBeUndefined();
	});

	it("fades the panels without focus by the setting", () => {
		expect(
			appearanceVariables(
				{ ...defaults, "appearance.dimInactive": 35 },
				themes.yaa,
			)["dock-inactive-opacity"],
		).toBe("0.65");
	});

	it("derives the accent's shades as the theme's are", () => {
		const channels = (hex: string | undefined) =>
			[1, 3, 5].map((at) => Number.parseInt(hex?.slice(at, at + 2) ?? "", 16));
		const theme = appearanceVariables(
			{
				...defaults,
				"appearance.customAccent": true,
			},
			themes.yaa,
		);
		for (const name of ["color-accent-soft", "color-focus"] as const) {
			const want = channels(tokenValues[name]);
			channels(theme[name]).forEach((channel, index) => {
				expect(Math.abs(channel - (want[index] ?? 0)), name).toBeLessThan(16);
			});
		}
		expect(mixColors("#ffffff", "#000000", 0.5)).toBe("#808080");
		const variables = appearanceVariables(
			{
				...defaults,
				"appearance.customAccent": true,
				"appearance.accent": "#ff8800",
			},
			themes.yaa,
		);
		expect(variables["color-accent"]).toBe("#ff8800");
		expect(variables["color-focus"]).toMatch(/^#[0-9a-f]{6}$/);
	});

	it("sets the chosen theme's tokens, and mixes the accent over its surface", () => {
		const variables = appearanceVariables(
			{
				...defaults,
				"appearance.customAccent": true,
				"appearance.accent": "#000000",
			},
			themes["catppuccin-latte"],
		);
		expect(variables["theme-scheme"]).toBe("light");
		expect(variables["color-surface"]).toBe("#eff1f5");
		expect(variables["color-accent"]).toBe("#000000");
		expect(variables["color-focus"]).toBe(
			mixColors("#000000", "#eff1f5", 0.59),
		);
	});

	it("scales the text, sets fonts before the theme's and drops the side edges", () => {
		const variables = appearanceVariables(
			{
				...defaults,
				"appearance.textSize": 110,
				"appearance.codeFont": "JetBrains Mono",
				"appearance.focusEdge": "top",
			},
			themes.yaa,
		);
		expect(variables["text-sm"]).toBe("14.3px");
		expect(variables["leading-tight"]).toBe("22px");
		// A ratio is not a length to scale: the theme's stays.
		expect(variables["leading-prose"]).toBeUndefined();
		expect(variables["font-mono"]).toBe(
			`"JetBrains Mono", ${tokenValues["font-mono"]}`,
		);
		expect(variables["spacing-focus-side"]).toBe("0px");
	});

	it("maps every file icon token to muted text when monochrome file icons are on", () => {
		const variables = appearanceVariables(
			{
				...defaults,
				"appearance.monoFileIcons": true,
			},
			themes.yaa,
		);
		const fileIconTokens = Object.keys(tokenValues).filter((name) =>
			name.startsWith("color-file-icon-"),
		);
		expect(fileIconTokens.length).toBeGreaterThan(0);
		for (const name of fileIconTokens) {
			expect(variables[name], name).toBe("var(--color-text-muted)");
		}
	});
});

describe("core settings pages", () => {
	it("list every core setting once", () => {
		const listed = coreSettingsSections.flatMap(({ groups }) =>
			groups.flatMap(({ keys }) => keys),
		);
		expect([...listed].sort()).toEqual(Object.keys(coreSettings).sort());
	});

	it("give each setting the chain of switches it depends on", () => {
		const settings = pages.flatMap(({ groups }) =>
			groups.flatMap(({ settings }) => settings),
		);
		const chainOf = (key: string) =>
			settings.find((setting) => setting.key === key)?.enabledBy;
		expect(chainOf("notifications.enabled")).toEqual([]);
		expect(chainOf("notifications.unread")).toEqual(["notifications.enabled"]);
		expect(chainOf("notifications.unreadSound")).toEqual([
			"notifications.unread",
			"notifications.enabled",
		]);
	});
});

describe("searchSettings", () => {
	it("keeps the settings holding every word, in their pages and groups", () => {
		const found = searchSettings(pages, "panel round");
		expect(found.map(({ id }) => id)).toEqual(["appearance"]);
		expect(found[0]?.groups.flatMap(({ settings }) => settings)).toEqual([
			expect.objectContaining({ key: "appearance.panelRadius" }),
		]);
	});

	it("matches a page's title and leaves out pages without a match", () => {
		const found = searchSettings(pages, "worktrees");
		expect(found.map(({ id }) => id)).toEqual(["worktrees"]);
		expect(searchSettings(pages, "nothing like this")).toEqual([]);
	});

	it("finds a page's settings without the page's own view", () => {
		const [found] = searchSettings(pages, "default permission");
		expect(found?.id).toBe("agents");
		expect(found?.view).toBeUndefined();
	});

	it("includes the Connectors core settings section", () => {
		const connectorsPage = pages.find(({ id }) => id === "connectors");
		expect(connectorsPage).toEqual(
			expect.objectContaining({
				id: "connectors",
				title: "Connectors",
				view: "connectors",
			}),
		);
	});
});

describe("groupConnectors", () => {
	const connector = (
		id: string,
		categories: ("source-control" | "issue-tracker")[],
	) => ({
		id,
		title: id,
		categories,
		auth: { kind: "none" as const },
	});

	it("groups connectors into the three role buckets in order and omits empty groups", () => {
		const grouped = groupConnectors([
			connector("jira", ["issue-tracker"]),
			connector("fake", ["source-control", "issue-tracker"]),
			connector("github", ["source-control"]),
			connector("gitlab", ["source-control"]),
		]);
		expect(
			grouped.map((group) => ({
				title: group.title,
				ids: group.connectors.map(({ id }) => id),
			})),
		).toEqual([
			{ title: "Source control", ids: ["github", "gitlab"] },
			{ title: "Source control and issue trackers", ids: ["fake"] },
			{ title: "Issue trackers", ids: ["jira"] },
		]);

		expect(groupConnectors([connector("jira", ["issue-tracker"])])).toEqual([
			{
				title: "Issue trackers",
				connectors: [connector("jira", ["issue-tracker"])],
			},
		]);
	});
});

describe("themes", () => {
	const dusk = {
		id: "app.dusk",
		origin: { kind: "app" as const },
		file: "/themes/dusk.json",
		theme: {
			name: "Dusk",
			kind: "dark" as const,
			color: { surface: "#101010" },
		},
	};

	it("lists the built-in themes, then the files, and why one is left out", () => {
		const { choices, problems } = themeChoicesOf([
			dusk,
			{
				id: "project.p1.team",
				origin: { kind: "project", project: "p1", projectName: "shop" },
				file: "/shop/.yaa/themes/team.json",
				theme: {
					name: "Team",
					kind: "light",
					color: { surfce: "#ffffff" },
				},
			},
			{
				id: "app.broken",
				origin: { kind: "app" },
				file: "/themes/broken.json",
				theme: null,
				problem: "The file is empty",
			},
		]);
		expect(choices[0]).toMatchObject({ id: "yaa", origin: "Built in" });
		expect(choices.slice(-2)).toEqual([
			expect.objectContaining({ id: "app.dusk", label: "Dusk", origin: "App" }),
			expect.objectContaining({ id: "project.p1.team", origin: "shop" }),
		]);
		expect(choices.at(-2)?.theme.variables["color-surface"]).toBe("#101010");
		expect(problems).toEqual([
			"/shop/.yaa/themes/team.json: no such token --color-surfce",
			"/themes/broken.json: The file is empty",
		]);
	});

	it("names a chosen theme no file has any more", () => {
		const { choices } = themeChoicesOf([dusk]);
		expect(themeOptions({ choices, ready: true }, "app.dusk").at(-1)).toEqual({
			value: "app.dusk",
			label: "Dusk (App)",
		});
		expect(themeOptions({ choices, ready: true }, "app.gone").at(-1)).toEqual({
			value: "app.gone",
			label: "app.gone (not found, showing yaa)",
		});
		expect(themeOptions({ choices, ready: false }, "app.gone").at(-1)).toEqual({
			value: "app.dusk",
			label: "Dusk (App)",
		});
	});

	it("picks the light theme only while following a light system", () => {
		expect(themeKey(false, false)).toBe("appearance.theme");
		expect(themeKey(true, true)).toBe("appearance.theme");
		expect(themeKey(true, false)).toBe("appearance.lightTheme");
	});
});
