<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingsAccess from "./SettingsAccess.svelte";
import SettingsDelete from "./SettingsDelete.svelte";
import SettingsProcessing from "./SettingsProcessing.svelte";
import SettingsSpace from "./SettingsSpace.svelte";

// A space's settings, one column: its name and icon, who reads it, what
// processes it, and deleting it.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<div class="page">
	<div class="column">
		<h2>{space.name} settings</h2>
		<SettingsSpace {knowledge} {space} />
		<SettingsAccess {knowledge} {space} />
		<SettingsProcessing {knowledge} {space} />
		<SettingsDelete {knowledge} {space} />
	</div>
</div>

<style>
.page {
	height: 100%;
	overflow: auto;
	padding: var(--spacing-4_5) var(--spacing-4);
	border-radius: var(--radius-panel);
	background: var(--color-surface);
}
.column {
	max-width: var(--spacing-add-card);
	margin: 0 auto;
}
h2 {
	margin: 0 0 var(--spacing-1);
	font-size: var(--text-title);
	font-weight: var(--font-weight-semibold);
}
</style>
