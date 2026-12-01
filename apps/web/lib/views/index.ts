// A project's views and the grids that show them
// (docs/spec/01-ui-layout-theming.md).
export { default as EmptyView } from "./EmptyView.svelte";
export { default as ViewBar } from "./ViewBar.svelte";
export { createViewActions, type ViewActions } from "./view-actions.ts";
export {
	type PanelEntry,
	panelCommands,
	viewCommands,
} from "./view-commands.ts";
export { createViews, type ViewsController } from "./views.svelte.ts";
