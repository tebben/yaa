<script lang="ts">
import { type Edge, type GraphRow, laneX } from "./graph-lanes.ts";

// A row's part of the graph: the lines through it and its commit's node.
let {
	row,
	shown,
	node,
}: {
	row: GraphRow;
	// How many lanes there is room for.
	shown: number;
	node: "work" | "head" | "local" | "remote" | "shared";
} = $props();

// The row's height, which the lines are drawn to.
const HEIGHT = 26;
const MIDDLE = HEIGHT / 2;
const x = (lane: number) => laneX(lane, shown);
const path = ({ from, to }: Edge, top: number) => {
	const bottom = top + MIDDLE;
	return from === to
		? `M${x(from)} ${top}V${bottom}`
		: `M${x(from)} ${top}C${x(from)} ${top + MIDDLE * 0.7} ${x(to)} ${top + MIDDLE * 0.3} ${x(to)} ${bottom}`;
};
const colour = (index: number) => `lane-${index % 5}`;
</script>

<svg width={x(shown)} height={HEIGHT} aria-hidden="true">
	{#each row.top as edge, index (index)}
		<path
			class={[colour(edge.colour), { dashed: edge.dashed }]}
			d={path(edge, 0)}
		/>
	{/each}
	{#each row.bottom as edge, index (index)}
		<path
			class={[colour(edge.colour), { dashed: edge.dashed }]}
			d={path(edge, MIDDLE)}
		/>
	{/each}
	<g class={[colour(row.colour), "node", node]}>
		{#if node === "head"}
			<circle cx={x(row.lane)} cy={MIDDLE} r="6" />
			<circle cx={x(row.lane)} cy={MIDDLE} r="2" />
		{:else}
			<circle cx={x(row.lane)} cy={MIDDLE} r="4" />
		{/if}
	</g>
</svg>

<style>
svg {
	flex: none;
	overflow: visible;
	fill: none;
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

/* Filled once it is on both sides; a ring while it is on one. */
.node circle {
	fill: var(--color-surface);
}

.shared circle {
	fill: currentColor;
}

.shared {
	color: var(--color-accent);
}

.shared.lane-1 {
	color: var(--color-tone-green);
}

.shared.lane-2 {
	color: var(--color-tone-orange);
}

.shared.lane-3 {
	color: var(--color-tone-purple);
}

.shared.lane-4 {
	color: var(--color-tone-cyan);
}

.remote circle {
	stroke-dasharray: 2.5 2;
}

.work circle {
	stroke: var(--color-text-muted);
	stroke-dasharray: 2.5 2;
}
</style>
