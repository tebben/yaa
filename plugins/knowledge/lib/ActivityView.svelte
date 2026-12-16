<script lang="ts">
import { Pause, Play, RotateCcw } from "@lucide/svelte";
import { Button, Page } from "@yaa/ui";
import { leftText, STAGES, stageWord } from "../format.ts";
import BatchCard from "./BatchCard.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// The processing queue (docs/spec/16-knowledge-base.md, Activity): a legend
// for the stage bars, then each batch, such as a sync or files added by
// hand, with how far it got and every file it is working on, has failed or
// does next. The queue can pause, and failed files run again together.
let { knowledge }: { knowledge: Knowledge } = $props();

const activity = $derived(knowledge.activity);
const LEGEND = [
	{ label: "done", tone: "done" },
	{ label: "running", tone: "running" },
	{ label: "failed", tone: "error" },
	{ label: "to do", tone: "idle" },
] as const;
const description = $derived.by(() => {
	if (activity.paused) return "paused: nothing runs until you resume";
	if (!knowledge.busy) return "idle: every document is processed";
	const { done, total } = knowledge.progress;
	const left = leftText(activity.leftMs);
	return `${done} of ${total} done${left === "" ? "" : ` · ${left}`}`;
});
const loose = $derived(activity.jobs.filter((job) => job.batch === null));
</script>

<Page title="Activity" {description} wide>
	{#snippet actions()}
		{#if knowledge.failedCount > 0}
			<Button onclick={() => void knowledge.retryFailed()}
				><RotateCcw size={13} /> Retry {knowledge.failedCount} failed</Button
			>
		{/if}
		<Button onclick={() => void knowledge.pause(!activity.paused)}>
			{#if activity.paused}
				<Play size={13} /> Resume
			{:else}
				<Pause size={13} /> Pause
			{/if}
		</Button>
	{/snippet}
	<div class="legend">
		{#each LEGEND as entry (entry.label)}
			<span class="key"
				><span
					class="swatch"
					style:background={`var(--color-state-${entry.tone})`}
				></span>
				{entry.label}</span
			>
		{/each}
		<span class="grow"></span>
		<span class="stages">{STAGES.map(stageWord).join(" · ")}</span>
	</div>
	{#each activity.batches as batch (batch.id)}
		<BatchCard
			{knowledge}
			{batch}
			jobs={activity.jobs.filter((job) => job.batch === batch.id)}
		/>
	{:else}
		{#if loose.length === 0}
			<p class="empty">Nothing processed in the last hour.</p>
		{/if}
	{/each}
	{#if loose.length > 0}
		<BatchCard
			{knowledge}
			batch={{
				id: -1,
				label: "Other",
				space: null,
				source: null,
				at: loose[0]?.at ?? Date.now(),
				total: loose.length,
				left: loose.length,
				settled: [],
				failed: loose.filter((job) => job.state === "failed").length,
			}}
			jobs={loose}
		/>
	{/if}
</Page>

<style>
.legend {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2) var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.key {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
}
.swatch {
	width: var(--spacing-3);
	height: var(--spacing-1);
	border-radius: var(--radius-chip);
}
.grow {
	flex: 1;
}
.stages {
	font-family: var(--font-mono);
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
