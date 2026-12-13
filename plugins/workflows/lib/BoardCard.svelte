<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { Button } from "@yaa/ui";
import { navPrimary, navRow } from "@yaa/ui/focus";
import { cardAction, runLine, runTone, timeInStage } from "../runs.ts";
import StageBar from "./StageBar.svelte";
import StateGlyph from "./StateGlyph.svelte";

// A run on the board: the issue key and the time in its stage, its title
// on two lines at most, what it is doing with its glyph and loop round, the
// stage bar, and when it waits on you its action. A click opens its worktree.
let {
	run,
	now,
	onopen,
}: { run: WorkflowRun; now: number; onopen: () => void } = $props();
const tone = $derived(runTone(run));
const action = $derived(cardAction(run));
</script>

<article class="card {tone}" {@attach navRow}>
	<button
		type="button"
		class="open"
		disabled={run.worktree === null}
		onclick={onopen}
		{@attach navPrimary}
	>
		<span class="top">
			<span class="key">{run.subject.key ?? run.workflow.name}</span>
			<span class="time">{timeInStage(run, now)}</span>
		</span>
		<span class="title">{run.subject.title}</span>
		<span class="line">
			<StateGlyph {tone} size={12} />
			<span class="what">{runLine(run)}</span>
			{#if run.round !== null}
				<span class="round">{run.round}</span>
			{/if}
		</span>
	</button>
	<StageBar {run} />
	{#if action !== undefined && run.worktree !== null}
		<span class="action">
			<Button variant="primary" onclick={onopen}>{action}</Button>
		</span>
	{/if}
</article>

<style>
.card {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-2_5) var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-panel);
	background: var(--color-raised);
}
.card.attention {
	border-color: var(--color-state-attention);
}
.card.error {
	border-color: var(--color-state-error);
}
.open {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	min-width: 0;
	text-align: left;
	outline: none;
}
/* The whole card is the button's; the action sits above it. */
.open::before {
	content: "";
	position: absolute;
	inset: 0;
}
.open:focus-visible::before {
	border-radius: var(--radius-panel);
	outline: 1px solid var(--color-focus);
}
.action {
	position: relative;
	align-self: flex-start;
}
.top {
	display: flex;
	justify-content: space-between;
	gap: var(--spacing-2);
}
.key {
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.time,
.round {
	flex: none;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.title {
	display: -webkit-box;
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-sm);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.what {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
