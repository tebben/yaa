// The settings screen's pages, search and model choices, the appearance
// settings as CSS variables, and the themes to choose from.

export { isNewer, updateTo } from "./lib/settings/agent-labels.ts";
export { appearanceVariables, mixColors } from "./lib/settings/appearance.ts";
export {
	type ConnectorGroup,
	groupConnectors,
} from "./lib/settings/connector-groups.ts";
export { coreSettingsSections } from "./lib/settings/core-sections.ts";
export { describeValue } from "./lib/settings/describe-value.ts";
export { modelList, modelOptions } from "./lib/settings/model-options.ts";
export {
	detailLayers,
	layerBelow,
	narrowerScope,
	placeOf,
	scopeAt,
	scopeLayer,
	withChange,
} from "./lib/settings/settings-layers.ts";
export {
	corePages,
	pagesReach,
	pluginPages,
	searchSettings,
} from "./lib/settings/settings-pages.ts";
export {
	missingTheme,
	themeChoicesOf,
	themeKey,
} from "./lib/settings/theme-choices.ts";
