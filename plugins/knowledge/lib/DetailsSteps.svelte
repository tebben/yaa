<script lang="ts">
import { Circle, CircleAlert, CircleCheck } from "@lucide/svelte";
import { clockText, type ProcessingStep } from "../table.ts";

// The processing steps of a document, each with what it found, its model
// and when it ran.
let { steps }: { steps: readonly ProcessingStep[] } = $props();
const ICONS = { done: CircleCheck, failed: CircleAlert, waiting: Circle };
</script>

<div class="steps">
	{#each steps as step (step.label)}
		{@const Icon = ICONS[step.state]}
		<div class="step">
			<span class={["icon", step.state]}><Icon size={14} /></span>
			<span>{step.label}</span>
			<span class="text"
				>{step.state === "waiting" ? "Waiting" : step.text}</span
			>
			<span class="at">{step.at === null ? "" : clockText(step.at)}</span>
		</div>
	{/each}
</div>

<style>
.steps {
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
}
.step {
	display: grid;
	grid-template-columns: var(--spacing-4_5) minmax(0, var(--spacing-form-label)) 1fr auto;
	gap: var(--spacing-2_5);
	align-items: center;
	padding: var(--spacing-1_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	font-size: var(--text-sm);
}
.step:first-child {
	border-top: 0;
}
.icon {
	display: flex;
}
.done {
	color: var(--color-state-done);
}
.failed {
	color: var(--color-state-error);
}
.waiting {
	color: var(--color-text-muted);
}
.text,
.at {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.at {
	font-variant-numeric: tabular-nums;
}
</style>
