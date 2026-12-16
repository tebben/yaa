<script lang="ts">
import { ChevronRight, Upload } from "@lucide/svelte";
import type { Batch, Job } from "@yaa/contracts/kb";
import { shortTime } from "../format.ts";
import JobRow from "./JobRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettledRow from "./SettledRow.svelte";
import { sourceIcon } from "./source-icon.ts";

// What queued files together, such as a sync or files added by hand: where
// they go, how many are done with a bar, then each file Activity lists,
// what the sync did with each file after ingest, and how many more wait.
let {
	knowledge,
	batch,
	jobs,
}: { knowledge: Knowledge; batch: Batch; jobs: readonly Job[] } = $props();

const source = $derived(
	knowledge.sources.find((entry) => entry.id === batch.source),
);
const Icon = $derived(source === undefined ? Upload : sourceIcon(source));
const where = $derived(
	batch.space === null ? "every space" : knowledge.spaceName(batch.space),
);
const done = $derived(batch.total - batch.left);
const more = $derived(
	batch.left -
		batch.failed -
		jobs.filter((job) => job.state !== "failed").length,
);
</script>

<section class="batch" aria-label={batch.label}>
	<header class="head">
		<span class="icon"><Icon size={15} /></span>
		<span class="label">{batch.label}</span>
		<span class="where">→ {where} · {shortTime(batch.at, Date.now())}</span>
		<span class="grow"></span>
		{#if batch.total > 0}
			<span class="count">{done} of {batch.total}</span>
			<span
				class="progress"
				role="progressbar"
				aria-valuemin={0}
				aria-valuemax={batch.total}
				aria-valuenow={done}
				style:--done={done / batch.total}
			></span>
		{/if}
	</header>
	{#each jobs as entry (entry.document)}
		<JobRow {knowledge} {entry} />
	{/each}
	{#each batch.settled as file, index (index)}
		<SettledRow {file} />
	{/each}
	{#if more > 0}
		<p class="more"><ChevronRight size={14} /> {more} more waiting</p>
	{:else if jobs.length === 0 && batch.settled.length === 0}
		<p class="more">Every file is processed.</p>
	{/if}
</section>

<style>
.batch {
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2_5) var(--spacing-3);
	font-size: var(--text-sm);
}
.icon {
	display: flex;
	color: var(--color-text-soft);
}
.label {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
.where,
.count {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
.grow {
	flex: 1;
}
.progress {
	width: var(--spacing-switcher-project);
	height: var(--spacing-1);
	border-radius: var(--radius-chip);
	background: linear-gradient(
		to right,
		var(--color-state-done) calc(var(--done) * 100%),
		var(--color-border-strong) 0
	);
}
.more {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
