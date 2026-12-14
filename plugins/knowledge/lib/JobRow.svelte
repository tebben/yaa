<script lang="ts">
import { CircleX, Clock, LoaderCircle, RotateCcw } from "@lucide/svelte";
import type { Job } from "@yaa/contracts/kb";
import { IconButton } from "@yaa/ui";
import { STAGES, stageName, stageStep } from "../format.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A document in the queue: its stages as a bar, the one it is in with how
// far it got, and for one that failed why and a retry.
let { knowledge, entry }: { knowledge: Knowledge; entry: Job } = $props();

const step = $derived(stageStep(entry.stage));
const Icon = $derived(kindIcon(entry.kind));
const detail = $derived.by(() => {
	if (entry.state === "failed") return entry.error ?? "failed";
	if (entry.state === "queued") return `waiting for ${stageName(entry.stage)}`;
	const progress = entry.progress;
	return progress === null
		? stageName(entry.stage)
		: `${stageName(entry.stage)} ${progress.done}/${progress.total}`;
});
const fill = $derived(
	entry.progress === null || entry.progress.total === 0
		? 0
		: entry.progress.done / entry.progress.total,
);
</script>

<div class="job" class:failed={entry.state === "failed"}>
	<span class="state">
		{#if entry.state === "failed"}
			<CircleX size={14} />
		{:else if entry.state === "running"}
			<LoaderCircle size={14} />
		{:else}
			<Clock size={14} />
		{/if}
	</span>
	<span class="kind"><Icon size={14} /></span>
	<button
		type="button"
		class="title"
		onclick={() => knowledge.openDocument(entry.document)}
	>
		{entry.title}
	</button>
	<span class="bar" aria-hidden="true">
		{#each STAGES as stage, index (stage)}
			<span
				class="step"
				class:done={index < step}
				class:now={index === step}
				title={stageName(stage)}
				style:--fill={index === step && entry.state === "running" ? fill : 0}
			></span>
		{/each}
	</span>
	<span class="detail" title={detail}>{detail}</span>
	{#if entry.state === "failed"}
		<IconButton
			icon={RotateCcw}
			label="Run again"
			size="row"
			onclick={() => void knowledge.retryDocument(entry.document)}
		/>
	{/if}
</div>

<style>
.job {
	display: grid;
	grid-template-columns: auto auto minmax(0, 1fr) auto minmax(
			0,
			var(--spacing-field)
		) auto;
	align-items: center;
	gap: var(--spacing-2_5);
	min-height: var(--spacing-row);
	padding: var(--spacing-1_5) var(--spacing-2) var(--spacing-1_5)
		var(--spacing-3_5);
	font-size: var(--text-sm);
}
.state,
.kind {
	display: flex;
	color: var(--color-text-muted);
}
.job:not(.failed) .state {
	color: var(--color-state-running);
}
.failed .state {
	color: var(--color-state-error);
}
.title {
	overflow: hidden;
	color: var(--color-text);
	text-align: left;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.title:hover {
	text-decoration: underline;
}
.bar {
	display: flex;
	gap: var(--spacing-0_5);
}
.step {
	width: var(--spacing-4_5);
	height: var(--spacing-1);
	border-radius: var(--radius-chip);
	background: linear-gradient(
		to right,
		var(--color-state-running) calc(var(--fill) * 100%),
		var(--color-border) 0
	);
}
.step.done {
	background: var(--color-state-running);
}
.failed .step.now {
	background: var(--color-state-error);
}
.detail {
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
