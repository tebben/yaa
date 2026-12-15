import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import {
	type SettingDefinitions,
	type SettingSpec,
	settingSpecs,
} from "@yaa/contracts/settings";
import type { SettingsSection } from "./core-sections.ts";
import type { SettingsScope } from "./settings-layers.ts";

// A setting with the switches it depends on: its `enabledBy`, that
// switch's own, and so on. It is enabled while they are all on.
export type ListedSetting = {
	key: string;
	spec: SettingSpec;
	enabledBy: readonly string[];
};
export type SettingsPageGroup = {
	title: string;
	settings: readonly ListedSetting[];
};

// A page of the settings screen, from core or from a plugin.
export type SettingsPage = Omit<
	SettingsSection,
	"groups" | "view" | "viewKeys"
> & {
	view?: SettingsSection["view"] | "project";
	// The settings its view shows in its own rows, which reach as far as
	// the scope tray offers.
	viewSettings?: readonly ListedSetting[];
	// The plugin that contributes it; core's pages have none.
	plugin?: { id: string; icon: string | undefined };
	// The project a page of its settings is for.
	project?: string;
	groups: readonly SettingsPageGroup[];
};

// One page per project, in the order projects were added: what only a
// project chooses (docs/spec/11-platform-services.md).
export const projectPages = (
	projects: readonly Pick<Project, "id" | "name">[],
): SettingsPage[] =>
	projects.map(({ id, name }) => ({
		id: `project:${id}`,
		title: name,
		description: "Project settings",
		view: "project",
		project: id,
		groups: [],
	}));

type SpecOf = (key: string) => SettingSpec | undefined;

// The setting with the chain of switches it depends on, stopping at a key
// without a spec or one already in the chain.
const listed = (key: string, spec: SettingSpec, specOf: SpecOf) => {
	const enabledBy: string[] = [];
	let next = spec.enabledBy;
	while (next !== undefined && next !== key && !enabledBy.includes(next)) {
		enabledBy.push(next);
		next = specOf(next)?.enabledBy;
	}
	return { key, spec, enabledBy };
};

// Core's pages, with each setting's spec from its schema. A key without a
// schema or a spec is left out.
export const corePages = (
	sections: readonly SettingsSection[],
	definitions: SettingDefinitions,
): SettingsPage[] => {
	const specOf: SpecOf = (key) => {
		const schema = Object.hasOwn(definitions, key)
			? definitions[key]
			: undefined;
		return schema && settingSpecs.get(schema);
	};
	const settingsOf = (keys: readonly string[]) =>
		keys.flatMap((key) => {
			const spec = specOf(key);
			return spec === undefined ? [] : [listed(key, spec, specOf)];
		});
	return sections.map(({ groups, viewKeys, ...section }) => ({
		...section,
		...(viewKeys === undefined ? {} : { viewSettings: settingsOf(viewKeys) }),
		groups: groups.map(({ title, keys }) => ({
			title,
			settings: settingsOf(keys),
		})),
	}));
};

// One page per plugin that contributes settings, in plugin order.
export const pluginPages = (
	manifests: readonly PluginManifest[],
): SettingsPage[] =>
	manifests.flatMap(({ id, contributes: { settings } }) =>
		settings === undefined
			? []
			: [
					{
						id,
						title: settings.title,
						description: settings.description,
						plugin: { id, icon: settings.icon },
						groups: settings.groups.map(({ title, settings }) => ({
							title,
							settings: Object.entries(settings).map(([key, spec]) =>
								listed(key, spec, (other) =>
									Object.hasOwn(settings, other) ? settings[other] : undefined,
								),
							),
						})),
					},
				],
	);

const haystack = (page: SettingsPage, group: string, setting: ListedSetting) =>
	[
		page.title,
		group,
		setting.key,
		setting.spec.title,
		setting.spec.description ?? "",
	]
		.join(" ")
		.toLowerCase();

// The most specific scope any setting on the pages may be set in: the
// settings screen offers only the scopes up to it. A project's own page
// and the app's views hold no setting a layer sets.
export const pagesReach = (pages: readonly SettingsPage[]): SettingsScope => {
	const scopes = pages.flatMap(({ groups, viewSettings }) =>
		[
			...groups.flatMap(({ settings }) => settings),
			...(viewSettings ?? []),
		].map(({ spec }) => spec.scope),
	);
	if (scopes.includes("worktree")) return "worktree";
	return scopes.includes("project") ? "project" : "app";
};

// The pages with only the settings `keep` holds, and without their views;
// pages and groups left with none go.
export const keepSettings = (
	pages: readonly SettingsPage[],
	keep: (setting: ListedSetting, page: SettingsPage, group: string) => boolean,
): SettingsPage[] =>
	pages.flatMap(({ view, viewSettings, ...page }) => {
		const groups = page.groups.flatMap(({ title, settings }) => {
			const found = settings.filter((setting) => keep(setting, page, title));
			return found.length === 0 ? [] : [{ title, settings: found }];
		});
		return groups.length === 0 ? [] : [{ ...page, groups }];
	});

// The settings whose page, group, key, title or description hold every
// word of the query, in their pages and groups; pages and groups with none
// are left out, and so is a page's own view.
export const searchSettings = (
	pages: readonly SettingsPage[],
	query: string,
): SettingsPage[] => {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return keepSettings(pages, (setting, page, group) => {
		const text = haystack(page, group, setting);
		return words.every((word) => text.includes(word));
	});
};
