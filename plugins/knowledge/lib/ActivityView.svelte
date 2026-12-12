<script lang="ts">
import { stageName } from "../format.ts";
import Group from "./Group.svelte";
import JobRow from "./JobRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import ModelRow from "./ModelRow.svelte";
import Page from "./Page.svelte";

// The processing queue by stage, then what runs and what failed, with its
// error and a retry, and the models that process them.
let { knowledge }: { knowledge: Knowledge } = $props();

const stages = $derived(Object.entries(knowledge.activity.stages));
</script>

<Page
	title="Activity"
	description={knowledge.busy
		? "processing documents in the background"
		: "idle: every document is processed"}
>
	<div class="stages">
		{#each stages as [stage, waiting] (stage)}
			<div class="tile">
				<span class="name">{stageName(stage)}</span
				><span class="number">{waiting}</span>
			</div>
		{/each}
		<div class="tile" class:failed={knowledge.activity.failed.length > 0}>
			<span class="name">failed</span
			><span class="number">{knowledge.activity.failed.length}</span>
		</div>
	</div>
	{#if knowledge.activity.running.length > 0}
		<Group title="Running">
			{#each knowledge.activity.running as entry (entry.document)}
				<JobRow {knowledge} {entry} failed={false} />
			{/each}
		</Group>
	{/if}
	{#if knowledge.activity.failed.length > 0}
		<Group title="Failed">
			{#each knowledge.activity.failed as entry (entry.document)}
				<JobRow {knowledge} {entry} failed />
			{/each}
		</Group>
	{/if}
	{#if knowledge.models.length > 0}
		<Group title="Models">
			{#each knowledge.models as model (model.id)}
				<ModelRow {knowledge} {model} />
			{/each}
		</Group>
	{/if}
</Page>

<style>
.stages {
	display: grid;
	grid-template-columns: repeat(
			auto-fill,
			minmax(var(--spacing-switcher-project), 1fr)
		);
	gap: var(--spacing-2);
}
.tile {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-2_5) var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.name {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.number {
	font-size: var(--text-title);
	font-variant-numeric: tabular-nums;
}
.failed .number {
	color: var(--color-state-error);
}
</style>
