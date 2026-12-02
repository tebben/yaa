// Project overview grid and layout persistence (docs/spec/02-worktrees.md).

export { default as OverviewDock } from "./OverviewDock.svelte";
export { createOverview, type OverviewController } from "./overview.svelte.ts";
export {
	createProjectConnectors,
	type ProjectConnectors,
} from "./project-connectors.svelte.ts";
