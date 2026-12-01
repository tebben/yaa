<script lang="ts">
import DockStack from "./DockStack.svelte";
import { OverviewDock } from "./overview/index.ts";
import WorktreeDock from "./WorktreeDock.svelte";
import type { Workbench } from "./workbench.svelte.ts";

// The grids of the worktrees and the overviews, each kept while it is off
// screen so what is in its panels stays as it was.
let {
	workbench,
	addKeys,
	onadd,
}: {
	workbench: Workbench;
	addKeys: readonly string[] | undefined;
	// Adds a panel to the grid on screen.
	onadd: () => void;
} = $props();
const { views, overview } = $derived(workbench);
</script>

<DockStack docks={views.docks} onScreen={workbench.onScreen}>
	{#snippet children(worktree, dock, visible)}
		<WorktreeDock {worktree} {dock} {visible} {views} {addKeys} {onadd} />
	{/snippet}
</DockStack>
<DockStack docks={overview.docks} onScreen={workbench.overviewOnScreen}>
	{#snippet children(project, dock, visible)}
		<OverviewDock {project} {dock} {visible} {overview} {addKeys} {onadd} />
	{/snippet}
</DockStack>
