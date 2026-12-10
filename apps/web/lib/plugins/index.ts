// Plugins in the renderer: the shared modules, plugin panels, plugin manager,
// commands and keys (docs/spec/03-plugins.md).
export { default as PluginFooterItem } from "./PluginFooterItem.svelte";
export { default as PluginSection } from "./PluginSection.svelte";
export { default as PluginsPanel } from "./PluginsPanel.svelte";
export { setPluginManager } from "./plugin-manager-context.ts";
export { setPluginPanels } from "./plugin-panels.ts";
export { createPluginRegistrations } from "./plugin-registrations.ts";
export type { MountedSection, SectionSlots } from "./plugin-sections.ts";
export { createPlugins, type PluginsController } from "./plugins.svelte.ts";
export { overviewScope } from "./project-panel-context.ts";
export { shareModules } from "./shared-modules.ts";
export { createConnectorAccess } from "./view-connectors.ts";
