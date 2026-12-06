<script lang="ts">
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { Segmented } from "@yaa/ui";
import { untrack } from "svelte";
import { RANGE_OPTIONS } from "./overview.ts";
import { createUsagePanel } from "./usage-panel.svelte.ts";

let { panel }: ProjectPanelProps = $props();
const state = createUsagePanel(untrack(() => panel));
</script>

<section class="usage" aria-label="Usage">
	<div class="bar">
		<span class="label">By model</span>
		<Segmented
			value={state.range}
			options={RANGE_OPTIONS}
			label="Time range"
			onchange={state.setRange}
		/>
	</div>
	<div class="body">
		{#if state.loaded && state.items.length === 0}
			<p class="note">No usage in this range.</p>
		{:else}
			<div class="cost">
				<span class="label">Cost (API rates)</span>
				<span class="amount">{state.cost}</span>
				<span class="label">
					estimate at list prices, not what a subscription bills{#if state.unpriced}
						, without the models that have no price
					{/if}
				</span>
			</div>
			<dl class="tiles">
				{#each state.tiles as tile (tile.label)}
					<div class="tile">
						<dt>{tile.label}</dt>
						<dd>{tile.value}</dd>
					</div>
				{/each}
			</dl>
			<table>
				<thead>
					<tr>
						<th>Model</th>
						<th>Input</th>
						<th>Output</th>
						<th>Total</th>
						<th>Cost</th>
					</tr>
				</thead>
				<tbody>
					{#each state.items as item (item.key)}
						<tr>
							<td class="name">
								<span class="model">{item.model}</span>
								<span class="provider">{item.provider}</span>
								<div class="track" aria-hidden="true">
									<div class="fill" style:--share={item.share}></div>
								</div>
							</td>
							<td>{item.input}</td>
							<td>{item.output}</td>
							<td>{item.total}</td>
							<td>{item.cost}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
	{#if state.problem}
		<p class="problem" role="alert">{state.problem}</p>
	{/if}
</section>

<style>
.usage {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.bar {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.label,
dt,
th {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: normal;
}
.body {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}
.cost {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	padding: var(--spacing-3);
}
.amount,
dd,
td:not(.name) {
	font-family: var(--font-mono);
	font-variant-numeric: tabular-nums;
}
.amount {
	font-size: var(--text-heading);
}
.tiles {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	border-block: 1px solid var(--color-border);
}
.tile {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	padding: var(--spacing-2) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.tile:nth-child(odd) {
	border-right: 1px solid var(--color-border);
}
.tile:nth-last-child(-n + 2) {
	border-bottom: none;
}
dd {
	font-size: var(--text-lg);
}
table {
	width: 100%;
	border-collapse: collapse;
	font-size: var(--text-sm);
}
th,
td {
	padding: var(--spacing-1_5) var(--spacing-2);
	text-align: right;
	white-space: nowrap;
}
th:first-child,
td:first-child {
	padding-left: var(--spacing-3);
	text-align: left;
}
th:last-child,
td:last-child {
	padding-right: var(--spacing-3);
}
.name {
	max-width: 0;
	min-width: 8rem;
}
.model {
	color: var(--color-text);
}
.provider {
	margin-left: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
tbody tr {
	border-top: 1px solid var(--color-border);
}
.track {
	height: 0.25rem;
	margin-top: var(--spacing-1);
	overflow: hidden;
	border-radius: var(--radius-chip);
	background: var(--color-border);
}
.fill {
	width: var(--share);
	height: 100%;
	border-radius: var(--radius-chip);
	background: var(--color-accent);
}
.note {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.problem {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
