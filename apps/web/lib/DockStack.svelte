<script lang="ts">
import type { DockController } from "@yaa/ui/dock";
import type { Snippet } from "svelte";

// Every opened dock stays mounted while hidden, so its panels keep their
// state across switches. A hidden one is inert, so what walks the page, such
// as flash, skips it.
let {
	docks,
	onScreen,
	children,
}: {
	docks: ReadonlyMap<string, DockController>;
	// The owner whose grid is on screen, if one is.
	onScreen: string | undefined;
	children: Snippet<[id: string, dock: DockController, visible: boolean]>;
} = $props();
</script>

{#each docks as [id, dock] (id)}
	{@const visible = onScreen === id}
	<div class={["size-full", !visible && "hidden"]} inert={!visible}>
		{@render children(id, dock, visible)}
	</div>
{/each}
