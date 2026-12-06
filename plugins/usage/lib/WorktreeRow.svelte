<script lang="ts">
import {
	type RequestBadge,
	requestLabel,
} from "@yaa/contracts/change-requests";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import { RequestIcon } from "@yaa/ui";
import { statusLabel, type WorktreeOverviewRow } from "./overview.ts";
import StateDot from "./StateDot.svelte";
import WorktreeUsageCells from "./WorktreeUsageCells.svelte";

// One worktree on one line of the overview table; it opens its details.
let {
	row,
	request,
	onselect,
}: {
	row: WorktreeOverviewRow;
	// The worktree's change request, if it has one.
	request: RequestBadge | undefined;
	onselect: (id: string) => void;
} = $props();
</script>

<button
	type="button"
	class={["row yaa-row", { dim: row.kind !== "open" }]}
	data-row
	onclick={() => onselect(row.id)}
>
	<StateDot state={row.state} label={statusLabel(row)} />
	<span class="branch-cell">
		<span class="branch">{row.branch}</span>
		{#if row.issue}
			<span class="badge issue" title="Started from the issue"
				>{issueLabel(row.issue)}</span
			>
		{/if}
		{#if row.main}
			<span class="badge">default</span>
		{:else if row.kind === "removed"}
			<span class="badge">removed</span>
		{/if}
	</span>
	<span class="request-cell">
		{#if request}
			<RequestIcon state={request.state} class="request-icon" />
			<span class="number">#{request.number}</span>
			<span class={["label", { failed: request.checks === "failed" }]}>
				{requestLabel(request)}
			</span>
		{:else}
			<span class="label">—</span>
		{/if}
	</span>
	<WorktreeUsageCells usage={row.usage} />
</button>

<style>
.row {
	display: grid;
	grid-template-columns: var(--wt-columns);
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	min-height: calc(var(--spacing-control) + var(--spacing-3));
	padding: var(--spacing-1_5) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	outline: none;
	cursor: pointer;
}
.row:hover,
.row:focus-visible {
	color: var(--color-text);
}
.dim {
	color: var(--color-text-muted);
}
.branch-cell,
.request-cell {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	white-space: nowrap;
}
.branch {
	overflow: hidden;
	font-family: var(--font-mono);
	text-overflow: ellipsis;
}
.badge {
	flex: none;
	padding: 0 var(--spacing-1);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
.badge.issue {
	font-family: var(--font-mono);
}
.label {
	overflow: hidden;
	color: var(--color-text-muted);
	text-overflow: ellipsis;
}
.request-cell :global(.request-icon) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}
.number {
	flex: none;
	font-family: var(--font-mono);
}
.failed {
	color: var(--color-tone-red);
}
</style>
