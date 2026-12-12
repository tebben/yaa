<script lang="ts">
import type { Project } from "@yaa/contracts/projects";
import { TextField } from "@yaa/ui";
import Field from "./Field.svelte";
import ProjectToggles from "./ProjectToggles.svelte";

// What a fact applies to: projects, paths and keywords decide which chats
// get it offered first.
let {
	projects,
	chosen = $bindable(),
	paths = $bindable(),
	keywords = $bindable(),
}: {
	projects: readonly Project[];
	chosen: readonly string[];
	paths: string;
	keywords: string;
} = $props();
</script>

<Field
	label="Applies to projects"
	detail="none: every project that reads its space"
>
	<ProjectToggles
		{projects}
		{chosen}
		ontoggle={(project, on) => {
			chosen = on ? [...chosen, project] : chosen.filter((p) => p !== project);
		}}
	/>
</Field>
<div class="pair">
	<Field label="Paths">
		<TextField
			bind:value={paths}
			aria-label="Paths"
			placeholder="infra/**, deploy/"
		/>
	</Field>
	<Field label="Keywords">
		<TextField
			bind:value={keywords}
			aria-label="Keywords"
			placeholder="deploy, release"
		/>
	</Field>
</div>

<style>
.pair {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: var(--spacing-3);
}
</style>
