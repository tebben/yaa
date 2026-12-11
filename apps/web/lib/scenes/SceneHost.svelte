<script lang="ts">
import type { ScenesController } from "./scenes.svelte.ts";

// The open scenes over the grid, under overlays, menus and the palette. Clicks
// pass through, except on what a scene marks as its own.
let { scenes }: { scenes: ScenesController } = $props();
</script>

{#each scenes.open as scene (scene)}
	<div class="pointer-events-none fixed inset-0 z-40 overflow-hidden">
		{#key scene.state.version}
			{#if scene.state.status === "ready"}
				{@const Scene = scene.state.component}
				{@const context = scene.state.context}
				<svelte:boundary onerror={scene.reportRenderError}>
					<Scene scene={context} />
				</svelte:boundary>
			{/if}
		{/key}
	</div>
{/each}
