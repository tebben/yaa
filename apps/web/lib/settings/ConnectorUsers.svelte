<script lang="ts">
// The projects that use a connector, each a link to its settings.
let {
	projects,
	onopen,
}: {
	projects: readonly { id: string; name: string }[];
	onopen(project: string): void;
} = $props();
</script>

{#if projects.length > 0}
	<p class="text-sm text-text-muted">
		Used by:
		{#each projects as project, index (project.id)}
			{#if index > 0}
				,
			{/if}
			<button
				type="button"
				class="cursor-pointer rounded-chip text-accent outline-focus hover:underline focus-visible:outline-1"
				onclick={() => onopen(project.id)}
			>
				{project.name}
			</button>
		{/each}
	</p>
{/if}
