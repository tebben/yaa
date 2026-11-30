<script lang="ts">
import type { ViewsController } from "./views/index.ts";
import WorktreeDock from "./WorktreeDock.svelte";

// Every opened worktree keeps its dock while hidden, so its panels keep
// their state.
let {
	views,
	onScreen,
	addKeys,
	onadd,
}: {
	views: ViewsController;
	// The worktree whose grid is on screen, if one is.
	onScreen: string | undefined;
	addKeys: readonly string[] | undefined;
	onadd: () => void;
} = $props();
</script>

{#each views.docks as [id, dock] (id)}
	{@const visible = onScreen === id}
	<div class={["size-full", !visible && "hidden"]}>
		<WorktreeDock worktree={id} {dock} {visible} {views} {addKeys} {onadd} />
	</div>
{/each}
