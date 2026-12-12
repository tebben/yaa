<script lang="ts">
import JobRow from "./JobRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import ViewHead from "./ViewHead.svelte";

// The processing queue by stage, then what failed, with its error and a retry.
let { knowledge }: { knowledge: Knowledge } = $props();

const stages = $derived(Object.entries(knowledge.activity.stages));
</script>

<ViewHead title="Activity" detail={knowledge.busy ? "Processing" : "Idle"} />
<div class="activity">
	<div class="stages">
		{#each stages as [stage, waiting] (stage)}
			<div class="tile">
				<span class="name">{stage}</span><span class="number">{waiting}</span>
			</div>
		{/each}
		<div class="tile">
			<span class="name">failed</span
			><span class="number">{knowledge.activity.failed.length}</span>
		</div>
	</div>
	{#if knowledge.activity.running.length > 0}
		<h3 class="heading">Running</h3>
		{#each knowledge.activity.running as entry (entry.document)}
			<JobRow {knowledge} {entry} failed={false} />
		{/each}
	{/if}
	<h3 class="heading">Failed</h3>
	{#each knowledge.activity.failed as entry (entry.document)}
		<JobRow {knowledge} {entry} failed />
	{:else}
		<p class="empty">Nothing failed.</p>
	{/each}
</div>

<style>
.activity {
	flex: 1;
	width: 100%;
	max-width: var(--spacing-reading);
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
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
	padding: var(--spacing-2_5) var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.name {
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.number {
	font-size: var(--text-title);
	font-variant-numeric: tabular-nums;
}
.heading {
	margin: var(--spacing-4) 0 var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.empty {
	margin: var(--spacing-1) 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
