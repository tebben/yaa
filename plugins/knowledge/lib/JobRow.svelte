<script lang="ts">
import { CircleX, LoaderCircle } from "@lucide/svelte";
import type { Job } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { STAGES, stageStep, stageWord } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A file in a batch: whether it waits, runs or failed, its stages as a bar
// (done, running, failed, to do), what it is doing or why it failed, and a
// retry for one that failed.
let { knowledge, entry }: { knowledge: Knowledge; entry: Job } = $props();

const step = $derived(stageStep(entry.stage));
const detail = $derived.by(() => {
	if (entry.state === "failed") return entry.error ?? "failed";
	if (entry.state === "queued")
		return step <= 0 ? "waiting" : `next: ${stageWord(entry.stage)}`;
	const progress = entry.progress;
	const unit = entry.stage === "embed" ? "passage" : "page";
	return progress === null
		? stageWord(entry.stage)
		: `${stageWord(entry.stage)} · ${unit} ${progress.done} of ${progress.total}`;
});
const stepState = (index: number) => {
	if (index < step) return "done";
	if (index > step) return "todo";
	return entry.state === "queued" ? "todo" : entry.state;
};
</script>

<div class="job">
	<span class={["state", entry.state]}>
		{#if entry.state === "failed"}
			<CircleX size={14} />
		{:else if entry.state === "running"}
			<LoaderCircle size={14} />
		{:else}
			<span class="waiting"></span>
		{/if}
	</span>
	<button
		type="button"
		class="title"
		onclick={() => void knowledge.showDocument(entry.document)}
	>
		{entry.title}
	</button>
	<span class="bar" aria-hidden="true">
		{#each STAGES as stage, index (stage)}
			<span class={["step", stepState(index)]}></span>
		{/each}
	</span>
	<span class="detail" title={detail}>{detail}</span>
	<span class="action">
		{#if entry.state === "failed"}
			<Button onclick={() => void knowledge.retryDocument(entry.document)}
				>Retry</Button
			>
		{/if}
	</span>
</div>

<style>
.job {
	display: grid;
	grid-template-columns:
		var(--spacing-4) minmax(0, 1fr) auto minmax(0, 1fr)
		auto;
	align-items: center;
	gap: var(--spacing-3);
	min-height: var(--spacing-panel-header);
	padding: var(--spacing-1) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	font-size: var(--text-sm);
}
.state {
	display: flex;
	justify-content: center;
	color: var(--color-text-muted);
}
.state.running {
	color: var(--color-state-running);
}
.state.failed {
	color: var(--color-state-error);
}
.waiting {
	width: var(--spacing-3);
	height: var(--spacing-3);
	border: 1px solid currentColor;
	border-radius: 50%;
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
	gap: var(--spacing-1);
}
.step {
	width: var(--spacing-switch);
	height: var(--spacing-1);
	border-radius: var(--radius-chip);
	background: var(--color-border-strong);
}
.step.done {
	background: var(--color-state-done);
}
.step.running {
	background: var(--color-state-running);
}
.step.failed {
	background: var(--color-state-error);
}
.detail {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.action {
	display: flex;
	justify-content: flex-end;
}
</style>
