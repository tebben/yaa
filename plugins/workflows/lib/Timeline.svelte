<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { navPrimary, navRow } from "@yaa/ui/focus";
import { stepSpan, stepTone } from "../runs.ts";
import StateGlyph from "./StateGlyph.svelte";

// A run's steps in the order they ran, each loop round its own row: state
// glyph, title, round and attempt, what it said, and how long it took. The
// selected row is the one the page shows the detail of.
let {
	run,
	now,
	selected,
	onselect,
}: {
	run: WorkflowRun;
	now: number;
	selected?: number | undefined;
	onselect?: ((index: number) => void) | undefined;
} = $props();

const note = (index: number): string => {
	const step = run.steps[index];
	if (step === undefined) return "";
	if (step.error !== null) return step.error;
	if (step.marked) return "marked done";
	if (step.state === "waiting" && run.waiting?.step === step.step) {
		return run.waiting.ask?.title ?? run.waiting.reason;
	}
	return step.type;
};
</script>

<ol class="timeline" aria-label="Steps">
	{#each run.steps as step, index (index)}
		<li>
			<button
				type="button"
				class="yaa-row row"
				class:yaa-row-selected={selected === index}
				aria-current={selected === index ? "step" : undefined}
				disabled={onselect === undefined}
				onclick={() => onselect?.(index)}
				{@attach navRow}
				{@attach navPrimary}
			>
				<StateGlyph tone={stepTone(step.state)} />
				<span class="text">
					<span class="title">
						{step.title}
						{#if step.rounds.length > 0}
							<span class="muted">· round {step.rounds.at(-1)}</span>
						{/if}
						{#if step.attempt > 1}
							<span class="muted">· attempt {step.attempt}</span>
						{/if}
					</span>
					<span class="note" class:failed={step.error !== null}
						>{note(index)}</span
					>
				</span>
				<span class="time">{stepSpan(step, now)}</span>
			</button>
		</li>
	{:else}
		<li class="empty">No step has started yet.</li>
	{/each}
</ol>

<style>
.timeline {
	margin: 0;
	padding: 0;
	list-style: none;
}
.row {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) auto;
	align-items: start;
	gap: var(--spacing-2_5);
	width: 100%;
	padding: var(--spacing-2) var(--spacing-3);
	text-align: left;
}
.row:disabled {
	cursor: default;
}
.text {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.title {
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.muted,
.note {
	color: var(--color-text-muted);
}
.note {
	overflow: hidden;
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.note.failed {
	color: var(--color-state-error);
}
.time {
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.empty {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
