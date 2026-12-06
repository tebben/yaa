<script lang="ts">
import { modelName } from "@yaa/contracts/model-name";
import type { DetailsView } from "./details.ts";
import { formatCost, formatCount, totalTokens } from "./figures.ts";

// The table of a worktree's usage by model: every bucket, the total and the
// cost, with a total row.
let { view }: { view: DetailsView } = $props();
const usage = $derived(view.usage);
const rows = $derived(
	usage === undefined
		? []
		: [
				...usage.models.map((figures) => ({
					key: JSON.stringify([figures.provider, figures.model]),
					model:
						figures.model === null ? "Unknown model" : modelName(figures.model),
					provider: view.providerTitle(figures.provider),
					figures,
				})),
				{
					key: "total",
					model: "Total",
					provider: undefined,
					figures: usage.total,
				},
			],
);
const count = (value: number | null | undefined) =>
	value === null || value === undefined ? "—" : formatCount(value);
</script>

<table>
	<thead>
		<tr>
			<th>Model</th>
			<th>Input</th>
			<th>Output</th>
			<th>Thinking</th>
			<th>Cache read</th>
			<th>Cache write</th>
			<th>Total</th>
			<th>Cost</th>
		</tr>
	</thead>
	<tbody>
		{#each rows as { key, model, provider, figures } (key)}
			{@const tokens = figures.tokens}
			<tr class={{ total: provider === undefined }}>
				<td>
					{model}
					{#if provider}
						<span class="provider">{provider}</span>
					{/if}
				</td>
				<td>{count(tokens?.input)}</td>
				<td>{count(tokens?.output)}</td>
				<td>{count(tokens?.reasoning)}</td>
				<td>{count(tokens?.cacheRead)}</td>
				<td>{count(tokens?.cacheWrite)}</td>
				<td>{count(tokens && totalTokens(tokens))}</td>
				<td>{formatCost(figures)}</td>
			</tr>
		{/each}
	</tbody>
</table>
<p class="note">
	Thinking is shown only where the agent reports it separately; otherwise it is
	inside Output and the cell shows —.
</p>

<style>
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
	padding-left: var(--spacing-4);
	text-align: left;
}
th:last-child,
td:last-child {
	padding-right: var(--spacing-4);
}
th {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: normal;
}
td {
	border-top: 1px solid var(--color-border);
	font-family: var(--font-mono);
	font-variant-numeric: tabular-nums;
}
td:first-child {
	font-family: var(--font-sans);
}
.provider {
	margin-left: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.total td {
	border-top-color: var(--color-border-strong);
	background: var(--color-raised);
	font-weight: var(--font-weight-medium);
}
.note {
	padding: var(--spacing-2) var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
