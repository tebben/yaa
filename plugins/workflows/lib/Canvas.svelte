<script lang="ts">
import { Controls, type Edge, SvelteFlow } from "@xyflow/svelte";
import {
	canvasLinks,
	canvasNodes,
	type StepNode as Step,
} from "../canvas-model.ts";
import type { Editor } from "./editor.svelte.ts";
import StepNode from "./StepNode.svelte";

// The workflow as a graph to edit with the pointer (docs/spec/10-workflows.md,
// The editor): drag a step to place it, drag from a port to a step to link
// them, click to select. A drafted change shows instead, locked, until kept
// or dropped.
let { editor }: { editor: Editor } = $props();
const nodeTypes = { step: StepNode };
const shown = $derived(editor.proposal?.definition ?? editor.working);
let nodes = $state.raw<Step[]>([]);
let edges = $state.raw<Edge[]>([]);

$effect(() => {
	if (shown === null) return;
	nodes = canvasNodes(shown, {
		selected: editor.selected,
		problems: (step) => editor.problemsOf(step).length,
		change: editor.proposal?.change ?? null,
		locked: editor.proposal !== null,
		catalog: editor.catalog,
	});
	edges = canvasLinks(shown, editor.selectedEdge);
});

const portOf = (id: string) => {
	const [step = "", port = ""] = id.split(":");
	return { step, port };
};
</script>

<div class="canvas">
	<SvelteFlow
		bind:nodes
		bind:edges
		{nodeTypes}
		fitView
		minZoom={0.2}
		deleteKey={null}
		nodesFocusable={false}
		proOptions={{ hideAttribution: true }}
		onnodeclick={({ node }) => editor.select(node.id)}
		onedgeclick={({ edge }) => editor.selectEdge(portOf(edge.id))}
		onpaneclick={() => editor.select(null)}
		onnodedragstop={({ targetNode }) =>
			targetNode && editor.place(targetNode.id, targetNode.position)}
		onconnect={({ source, sourceHandle, target }) =>
			editor.connect({ step: source, port: sourceHandle ?? "next" }, target)}
	>
		<Controls showLock={false} />
	</SvelteFlow>
</div>

<style>
.canvas {
	flex: 1;
	min-width: 0;
	min-height: 0;
	background: var(--color-chrome);
	--xy-background-color: var(--color-chrome);
	--xy-edge-stroke: var(--color-border-strong);
	--xy-edge-stroke-selected: var(--color-focus);
	--xy-edge-label-background-color: var(--color-chrome);
	--xy-edge-label-color: var(--color-text-muted);
	--xy-handle-background-color: var(--color-raised);
	--xy-handle-border-color: var(--color-border-strong);
	--xy-controls-button-background-color: var(--color-raised);
	--xy-controls-button-background-color-hover: var(--color-hover);
	--xy-controls-button-color: var(--color-text-soft);
	--xy-controls-button-border-color: var(--color-border);
	--xy-controls-box-shadow: none;
}
.canvas :global(.svelte-flow__node-step) {
	padding: 0;
	border: none;
	background: none;
}
.canvas :global(.link.body path),
.canvas :global(.link.again path) {
	stroke-dasharray: 4 3;
}
.canvas :global(.svelte-flow__edge-text) {
	font-size: var(--text-xs);
}
</style>
