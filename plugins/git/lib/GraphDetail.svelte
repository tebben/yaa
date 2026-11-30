<script lang="ts">
import GraphFiles from "./GraphFiles.svelte";
import { changeFileRows, commitFileRows } from "./graph-files.ts";
import { type GraphRow, laneX } from "./graph-lanes.ts";
import { type GraphPanelController, WORK } from "./graph-panel.svelte.ts";

// What an unfolded row shows under itself, with the graph's lines running on
// beside it: a commit's message and files, or the uncommitted changes.
let {
	graph,
	hash,
	row,
	shown,
}: {
	graph: GraphPanelController;
	hash: string;
	row: GraphRow;
	shown: number;
} = $props();
const details = $derived(hash === WORK ? undefined : graph.details.get(hash));
const total = (side: "added" | "removed") =>
	details?.files.reduce((sum, file) => sum + (file[side] ?? 0), 0) ?? 0;
</script>

<div class="detail">
	<svg width={laneX(shown, shown + 1)} aria-hidden="true">
		{#each row.bottom as edge, index (index)}
			<line
				class={[`lane-${edge.colour % 5}`, { dashed: edge.dashed }]}
				x1={laneX(edge.to, shown)}
				x2={laneX(edge.to, shown)}
				y1="0"
				y2="100%"
			/>
		{/each}
	</svg>
	<div class="content" style:margin-left={`${laneX(shown, shown + 1)}px`}>
		{#if hash === WORK}
			<GraphFiles {graph} files={changeFileRows(graph.changes)} />
		{:else if details}
			{#if details.body}
				<p class="body">{details.body}</p>
			{/if}
			<p class="totals">
				{details.files.length}
				{details.files.length === 1 ? "file" : "files"}
				<span class="added">+{total("added")}</span>
				<span class="removed">−{total("removed")}</span>
			</p>
			<GraphFiles {graph} files={commitFileRows(details.files)} />
		{:else}
			<p class="totals">Reading the commit…</p>
		{/if}
	</div>
</div>

<style>
.detail {
	position: relative;
	background: var(--color-raised);
}

/* As high as what it runs beside, which alone sizes the row. */
svg {
	position: absolute;
	top: 0;
	left: 0;
	height: 100%;
	overflow: hidden;
	stroke-width: 2;
}

.lane-0 {
	stroke: var(--color-accent);
}

.lane-1 {
	stroke: var(--color-tone-green);
}

.lane-2 {
	stroke: var(--color-tone-orange);
}

.lane-3 {
	stroke: var(--color-tone-purple);
}

.lane-4 {
	stroke: var(--color-tone-cyan);
}

.dashed {
	stroke-dasharray: 3 3;
}

.content {
	min-width: 0;
	padding: var(--spacing-1) 0;
}

.body,
.totals {
	padding: 0 var(--spacing-3) var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	overflow-wrap: anywhere;
}

.body {
	white-space: pre-wrap;
}

.added {
	color: var(--color-state-done);
}

.removed {
	color: var(--color-state-error);
}
</style>
