<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import type { BranchStage, StageStep } from "@yaa/contracts/branch-stage";
import Icon from "./Icon.svelte";

// Where the branch stands, under the git and pull request panels' headers:
// each step ticked when what is there now has been through it, the first one
// that has not marked. `short` is the host's short word for a request.
let { stage, short }: { stage: BranchStage; short: string } = $props();

const names: Record<StageStep, string> = {
	commit: "Commit",
	push: "Push",
	request: "",
	merge: "Merge",
	finish: "Finish",
};
const label = (step: StageStep) =>
	step !== "request"
		? names[step]
		: stage.request === null
			? short
			: `${short} #${stage.request.number}`;
</script>

<!-- In a narrow panel only the marked step keeps its name. -->
<div class="line">
	<ol class="stages" aria-label="Where the branch stands">
		{#each stage.steps as { step, done }, index (step)}
			{#if index > 0}
				<li
					class={["sep", done && stage.steps[index - 1]?.done && "done"]}
					aria-hidden="true"
				></li>
			{/if}
			<li
				class={["step", done && "done", stage.now === step && "now"]}
				aria-current={stage.now === step ? "step" : undefined}
				title={label(step)}
			>
				{#if done}
					<Icon icon={Check} class="size-3" />
				{:else}
					<span class="dot"></span>
				{/if}
				<span class="name">{label(step)}</span>
			</li>
		{/each}
	</ol>
</div>

<style>
.line {
	flex: none;
	container-type: inline-size;
	border-bottom: 1px solid var(--color-border);
}
@container (width < 22rem) {
	.step:not(.now) .name {
		display: none;
	}
}
.stages {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-row);
	padding: 0 var(--spacing-3);
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.step {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
}
.step.done {
	color: var(--color-text-soft);
}
.step.done :global(svg) {
	color: var(--color-tone-green);
}
.step.now {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
.dot {
	width: var(--spacing-2);
	height: var(--spacing-2);
	border: 1.5px solid var(--color-border-strong);
	border-radius: 50%;
}
.now .dot {
	border-color: var(--color-accent);
	background: var(--color-accent);
}
.sep {
	flex: 1;
	min-width: var(--spacing-1_5);
	height: 1px;
	background: var(--color-border-strong);
}
.sep.done {
	background: color-mix(in srgb, var(--color-tone-green) 50%, transparent);
}
</style>
