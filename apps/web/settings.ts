// The settings screen's pages, search and model choices, the appearance
// settings as CSS variables, and the themes to choose from.
export { appearanceVariables, mixColors } from "./lib/settings/appearance.ts";
export {
	type ConnectorGroup,
	groupConnectors,
} from "./lib/settings/connector-groups.ts";
export { coreSettingsSections } from "./lib/settings/core-sections.ts";
export { modelOptions } from "./lib/settings/model-options.ts";
export {
	corePages,
	pluginPages,
	searchSettings,
} from "./lib/settings/settings-pages.ts";
export {
	themeChoicesOf,
	themeKey,
	themeOptions,
} from "./lib/settings/theme-choices.ts";
