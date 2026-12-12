import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Project } from "@yaa/contracts/projects";
import {
	type SettingDefinitions,
	type SettingSpec,
	settingSpecs,
} from "@yaa/contracts/settings";
import type { SettingsSection } from "./core-sections.ts";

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
export type SettingsPage = Omit<SettingsSection, "groups" | "view"> & {
	view?: SettingsSection["view"] | "project";
	// The plugin that contributes it; core's pages have none.
	plugin?: { id: string; icon: string | undefined };
	// The project a page of its settings is for.
	project?: string;
	groups: readonly SettingsPageGroup[];
};

// One page per project, in the order projects were added: what the project
// chooses for itself (docs/spec/11-platform-services.md).
export const projectPages = (
	projects: readonly Pick<Project, "id" | "name">[],
): SettingsPage[] =>
	projects.map(({ id, name }) => ({
		id: `project:${id}`,
		title: name,
		description:
			"The project's default agent, its issue tracker, how New issue drafts, how its requests are merged, and which events notify.",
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
	return sections.map(({ groups, ...section }) => ({
		...section,
		groups: groups.map(({ title, keys }) => ({
			title,
			settings: keys.flatMap((key) => {
				const spec = specOf(key);
				return spec === undefined ? [] : [listed(key, spec, specOf)];
			}),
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

// The settings whose page, group, key, title or description hold every
// word of the query, in their pages and groups; pages and groups with none
// are left out, and so is a page's own view.
export const searchSettings = (
	pages: readonly SettingsPage[],
	query: string,
): SettingsPage[] => {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return pages.flatMap(({ view, ...page }) => {
		const groups = page.groups.flatMap(({ title, settings }) => {
			const found = settings.filter((setting) => {
				const text = haystack(page, title, setting);
				return words.every((word) => text.includes(word));
			});
			return found.length === 0 ? [] : [{ title, settings: found }];
		});
		return groups.length === 0 ? [] : [{ ...page, groups }];
	});
};

// Whether a value is the setting's default, so there is nothing to reset.
export const isDefault = (spec: SettingSpec, value: unknown) =>
	JSON.stringify(value) === JSON.stringify(spec.default);
