<script lang="ts">
import type { Project } from "@yaa/contracts/projects";
import Chip from "./Chip.svelte";

// A chip per project, pressed for the ones chosen; a press turns one on or
// off.
let {
	projects,
	chosen,
	ontoggle,
}: {
	projects: readonly Project[];
	chosen: readonly string[];
	ontoggle(project: string, on: boolean): void;
} = $props();
</script>

<div class="projects">
	{#each projects as project (project.id)}
		<Chip
			pressed={chosen.includes(project.id)}
			onclick={() => ontoggle(project.id, !chosen.includes(project.id))}
			>{project.name}</Chip
		>
	{:else}
		<span class="none">No projects yet.</span>
	{/each}
</div>

<style>
.projects {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
}
.none {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
