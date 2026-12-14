<script lang="ts">
import type { Job } from "@yaa/contracts/kb";
import { Button, Page } from "@yaa/ui";
import { count, leftText, stageName } from "../format.ts";
import Group from "./Group.svelte";
import JobRow from "./JobRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// The processing queue (docs/spec/16-knowledge-base.md, Activity): what
// waits in each stage, then each batch, such as a sync or files added by
// hand, with how far it got and every file it is working on, has failed or
// does next. The queue can pause, and failed files run again together.
let { knowledge }: { knowledge: Knowledge } = $props();

const activity = $derived(knowledge.activity);
const stages = $derived(Object.entries(activity.stages));
const loose = $derived(activity.jobs.filter((job) => job.batch === null));
const description = $derived.by(() => {
	if (activity.paused) return "paused: nothing is processed until you resume";
	if (!knowledge.busy) return "idle: every document is processed";
	const { done, total } = knowledge.progress;
	const left = leftText(activity.leftMs);
	return `${done} of ${total} processed${left === "" ? "" : `, ${left}`}`;
});
// Files of a batch still to process that Activity does not list.
const unshown = (waiting: number, jobs: readonly Job[]) =>
	waiting - jobs.filter((job) => job.state !== "failed").length;
const spaceName = (id: string | null) =>
	id === null
		? "every space"
		: (knowledge.spaces.find((space) => space.id === id)?.name ?? id);
</script>

<Page title="Activity" {description}>
	{#snippet actions()}
		{#if knowledge.failedCount > 0}
			<Button onclick={() => void knowledge.retryFailed()}>
				Retry {knowledge.failedCount} failed
			</Button>
		{/if}
		<Button onclick={() => void knowledge.pause(!activity.paused)}>
			{activity.paused ? "Resume" : "Pause"}
		</Button>
	{/snippet}
	<div class="stages">
		{#each stages as [stage, waiting] (stage)}
			<div class="tile">
				<span class="name">{stageName(stage)}</span
				><span class="number">{waiting}</span>
			</div>
		{/each}
		<div class="tile" class:failed={knowledge.failedCount > 0}>
			<span class="name">Failed</span
			><span class="number">{knowledge.failedCount}</span>
		</div>
	</div>
	{#each activity.batches as batch (batch.id)}
		{@const jobs = activity.jobs.filter((job) => job.batch === batch.id)}
		{@const done = batch.total - batch.left}
		<Group
			title={batch.label}
			detail={`${spaceName(batch.space)} · ${done} of ${count(batch.total, "file", "files")}${batch.failed > 0 ? ` · ${batch.failed} failed` : ""}`}
		>
			<div
				class="progress"
				role="progressbar"
				aria-valuemin={0}
				aria-valuemax={batch.total}
				aria-valuenow={done}
				style:--done={batch.total === 0 ? 1 : done / batch.total}
			></div>
			{#each jobs as entry (entry.document)}
				<JobRow {knowledge} {entry} />
			{:else}
				<p class="empty">Every file is processed.</p>
			{/each}
			{@const more = unshown(batch.left - batch.failed, jobs)}
			{#if more > 0}
				<p class="empty">and {more} more waiting</p>
			{/if}
		</Group>
	{/each}
	{#if loose.length > 0}
		<Group title="Other" detail={count(loose.length, "file", "files")}>
			{#each loose as entry (entry.document)}
				<JobRow {knowledge} {entry} />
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
.progress {
	height: var(--spacing-0_5);
	background: linear-gradient(
		to right,
		var(--color-state-running) calc(var(--done) * 100%),
		var(--color-border) 0
	);
}
.empty {
	margin: 0;
	padding: var(--spacing-1_5) var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
