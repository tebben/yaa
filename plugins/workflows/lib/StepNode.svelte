<script lang="ts">
import { CircleAlert } from "@lucide/svelte";
import { Handle, type NodeProps, Position } from "@xyflow/svelte";
import type { StepNode } from "../canvas-model.ts";
import { STEP_KINDS } from "../step-kinds.ts";

// A step on the canvas: a raised card edged in its group's colour, a handle
// in at the top, one out per port at the foot, and on the right the way
// into a loop's body or a parallel step's branches, and a loop's way back.
let { data, selected }: NodeProps<StepNode> = $props();
const kind = $derived(STEP_KINDS[data.type]);
const spread = (index: number) =>
	`left: ${((index + 1) * 100) / (data.ports.length + 1)}%`;
</script>

<div
	class="node {data.group}"
	class:selected
	class:added={data.drafted === "added"}
	class:changed={data.drafted === "changed"}
>
	<Handle type="target" position={Position.Top} id="in" />
	<span class="icon"><kind.icon size={14} /></span>
	<span class="text">
		<span class="title">{data.title}</span>
		<span class="summary">{data.summary || kind.label}</span>
	</span>
	{#if data.problems > 0}
		<span class="problem" title="{data.problems} problems">
			<CircleAlert size={14} />
		</span>
	{/if}
	{#each data.ports as port, index (port)}
		<Handle
			type="source"
			position={Position.Bottom}
			id={port}
			style={spread(index)}
		/>
	{/each}
	{#if data.inside}
		<Handle
			type="source"
			position={Position.Right}
			id="body"
			style="top: 35%"
		/>
	{/if}
	{#if data.loop}
		<Handle
			type="target"
			position={Position.Right}
			id="again"
			style="top: 70%"
		/>
	{/if}
</div>

<style>
.node {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	box-sizing: border-box;
	width: var(--spacing-workflow-node);
	height: var(--spacing-workflow-node-height);
	padding: 0 var(--spacing-3);
	border: 1px solid var(--color-border);
	border-top: 3px solid var(--group);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	--group: var(--color-tone-neutral);
}
.git {
	--group: var(--color-tone-green);
}
.agent {
	--group: var(--color-tone-purple);
}
.flow {
	--group: var(--color-tone-blue);
}
.ask {
	--group: var(--color-tone-orange);
}
.tracker {
	--group: var(--color-tone-cyan);
}
.knowledge {
	--group: var(--color-tone-red);
}
.selected {
	outline: 2px solid var(--color-focus);
	outline-offset: 1px;
}
.added {
	border-color: var(--color-state-done);
	border-style: dashed;
}
.changed {
	border-color: var(--color-state-attention);
	border-style: dashed;
}
.icon {
	display: flex;
	flex: none;
	color: var(--group);
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}
.title,
.summary {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.title {
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.summary {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.problem {
	display: flex;
	flex: none;
	color: var(--color-state-error);
}
</style>
