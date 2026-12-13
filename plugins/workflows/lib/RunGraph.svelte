<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { workflowGraph } from "../graph.ts";
import { stepTone } from "../runs.ts";

// The run's workflow as a read-only graph: steps in layers top to bottom,
// each in the colour of how it last ran; a repeat's body hangs off it dashed.
let { run }: { run: WorkflowRun } = $props();

// Sizes in the drawing's own units, which the SVG scales to fit.
const WIDTH = 168;
const HEIGHT = 44;
const GAP_X = 24;
const GAP_Y = 40;
const graph = $derived(workflowGraph(run.definition));
const place = (layer: number, row: number) => ({
	x: row * (WIDTH + GAP_X) + 8,
	y: layer * (HEIGHT + GAP_Y) + 8,
});
const at = $derived(
	new Map(graph.nodes.map((node) => [node.id, place(node.layer, node.row)])),
);
const tone = (id: string) => {
	const last = run.steps.findLast(({ step }) => step === id);
	return last === undefined ? "pending" : stepTone(last.state);
};
const box = $derived({
	width: graph.rows * (WIDTH + GAP_X) - GAP_X + 16,
	height: graph.layers * (HEIGHT + GAP_Y) - GAP_Y + 16,
});
</script>

<svg
	class="graph"
	viewBox="0 0 {box.width} {box.height}"
	width={box.width}
	height={box.height}
	role="img"
	aria-label="The workflow's steps"
>
	{#each graph.edges as edge (`${edge.from}-${edge.to}-${edge.label}`)}
		{@const from = at.get(edge.from)}
		{@const to = at.get(edge.to)}
		{#if from && to}
			{@const x1 = from.x + WIDTH}
			{@const y1 = from.y + HEIGHT / 2}
			{@const y2 = to.y + HEIGHT / 2}
			<path
				class="edge"
				class:body={edge.body}
				d="M {x1} {y1} C {x1 + GAP_X / 2} {y1}, {to.x -
					GAP_X / 2} {y2}, {to.x} {y2}"
			/>
			{#if edge.label !== null}
				<text class="port" x={x1 + 4} y={y1 - 4}>{edge.label}</text>
			{/if}
		{/if}
	{/each}
	{#each graph.nodes as node (node.id)}
		{@const spot = place(node.layer, node.row)}
		<g class="node {tone(node.id)}" class:current={run.current === node.id}>
			<rect x={spot.x} y={spot.y} width={WIDTH} height={HEIGHT} rx="6" />
			<text class="title" x={spot.x + 10} y={spot.y + 18}>
				{node.title.length > 22 ? `${node.title.slice(0, 21)}…` : node.title}
			</text>
			<text class="type" x={spot.x + 10} y={spot.y + 34}>{node.type}</text>
		</g>
	{/each}
</svg>

<style>
.graph {
	display: block;
	margin: 0 auto;
}
.edge {
	fill: none;
	stroke: var(--color-border-strong);
	stroke-width: 1.5;
}
.edge.body {
	stroke-dasharray: 4 3;
}
.port,
.type {
	fill: var(--color-text-muted);
	font-size: 10px;
}
.node rect {
	fill: var(--color-raised);
	stroke: var(--color-border);
}
.node.current rect {
	stroke-width: 2;
}
.node.running rect {
	stroke: var(--color-state-running);
}
.node.attention rect {
	stroke: var(--color-state-attention);
}
.node.error rect {
	stroke: var(--color-state-error);
}
.node.done rect {
	stroke: var(--color-state-done);
}
.title {
	fill: var(--color-text);
	font-size: 12px;
}
</style>
