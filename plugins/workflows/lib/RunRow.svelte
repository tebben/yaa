<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { navPrimary, navRow } from "@yaa/ui/focus";
import { runLine, runStateLabel, runSubject, runTone } from "../runs.ts";
import StateGlyph from "./StateGlyph.svelte";

// A run in a list: the workflow and what it is about, its state, and under
// them the project and what it is doing.
let {
	run,
	project,
	selected,
	onclick,
}: {
	run: WorkflowRun;
	project: string;
	selected: boolean;
	onclick: () => void;
} = $props();
</script>

<button
	type="button"
	class="yaa-row row"
	class:yaa-row-selected={selected}
	aria-current={selected ? "true" : undefined}
	{onclick}
	{@attach navRow}
	{@attach navPrimary}
>
	<span class="line">
		<span class="title">{run.workflow.name} · {runSubject(run)}</span>
		<span class="state">
			<StateGlyph tone={runTone(run)} size={12} />
			{runStateLabel(run)}
		</span>
	</span>
	<span class="sub">{project} · {runLine(run)}</span>
</button>

<style>
.row {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	width: 100%;
	padding: var(--spacing-2) var(--spacing-3);
	text-align: left;
}
.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.state {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.sub {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
