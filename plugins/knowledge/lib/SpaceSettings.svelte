<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import type { Knowledge } from "./knowledge.svelte.ts";
import SpaceAccess from "./SpaceAccess.svelte";
import SpaceOwn from "./SpaceOwn.svelte";
import SpacePlugins from "./SpacePlugins.svelte";
import SpaceProcessing from "./SpaceProcessing.svelte";
import SpaceTags from "./SpaceTags.svelte";

// A space's settings: who reads it, what processes it and the plugins that
// use it; its tags; and, for a space of the user's, its name, icon and
// deleting it.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<div class="settings">
	<div class="column">
		<SpaceAccess {knowledge} {space} />
		<SpaceProcessing {knowledge} {space} />
		<SpacePlugins {knowledge} {space} />
	</div>
	<div class="column">
		<SpaceTags {knowledge} {space} />
		<SpaceOwn {knowledge} {space} />
	</div>
</div>

<style>
.settings {
	display: grid;
	grid-template-columns: repeat(
			auto-fit,
			minmax(var(--spacing-workflow-side), 1fr)
		);
	gap: var(--spacing-4);
}
.column {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-4);
	min-width: 0;
}
</style>
