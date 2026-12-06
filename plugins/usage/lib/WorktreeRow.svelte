<script lang="ts">
import {
	type RequestBadge,
	requestLabel,
} from "@yaa/contracts/change-requests";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import { RequestIcon } from "@yaa/ui";
import { stateLabels, type WorktreeOverviewRow } from "./overview.ts";
import WorktreeUsageCells from "./WorktreeUsageCells.svelte";

// One worktree row in the overview table: open and settled rows open on
// click; removed rows stay as history.
let {
	row,
	request,
	onopen,
}: {
	row: WorktreeOverviewRow;
	// The worktree's change request, if it has one.
	request: RequestBadge | undefined;
	onopen: (id: string) => void;
} = $props();
</script>

{#snippet cells()}
	<span class="branch-cell">
		<span class="branch">{row.branch}</span>
		{#if row.main}
			<span class="badge">default</span>
		{:else if row.kind === "removed"}
			<span class="badge">removed</span>
		{/if}
		{#if row.issue}
			<span class="badge issue" title="Started from the issue"
				>{issueLabel(row.issue)}</span
			>
		{/if}
	</span>
	<span class="state-cell">
		{#if row.state}
			<span class="dot" data-state={row.state} aria-hidden="true"></span>
			<span>{stateLabels[row.state]}</span>
		{:else if row.kind === "settled"}
			<span class="dot" aria-hidden="true"></span>
			<span>Settled</span>
		{:else}
			<span class="muted">—</span>
		{/if}
	</span>
	<span class="request-cell">
		{#if request}
			<RequestIcon state={request.state} class="request-icon" />
			<span class="number">#{request.number}</span>
			<span class={["muted", { failed: request.checks === "failed" }]}>
				{requestLabel(request)}
			</span>
		{:else}
			<span class="muted">—</span>
		{/if}
	</span>
	<WorktreeUsageCells usage={row.usage} />
{/snippet}

{#if row.kind === "removed"}
	<div class="row removed">{@render cells()}</div>
{:else}
	<button
		type="button"
		class={["row yaa-row", { settled: row.kind === "settled" }]}
		data-row
		onclick={() => onopen(row.id)}
	>
		{@render cells()}
	</button>
{/if}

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
}
button.row {
	cursor: pointer;
}
button.row:hover,
button.row:focus-visible {
	color: var(--color-text);
}
.settled,
.removed {
	color: var(--color-text-muted);
}
.branch-cell,
.state-cell,
.request-cell {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
}
.branch {
	overflow: hidden;
	font-family: var(--font-mono);
	text-overflow: ellipsis;
	white-space: nowrap;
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
.dot {
	flex: none;
	width: 0.5rem;
	height: 0.5rem;
	border-radius: 9999px;
	background: var(--color-state-idle);
}
.dot[data-state="running"] {
	background: var(--color-state-running);
}
.dot[data-state="attention"],
.dot[data-state="unread"] {
	background: var(--color-state-attention);
}
.dot[data-state="error"] {
	background: var(--color-state-error);
}
.dot[data-state="done"] {
	background: var(--color-state-done);
}
.muted {
	color: var(--color-text-muted);
}
.request-cell :global(.request-icon) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}
.number {
	font-family: var(--font-mono);
}
.failed {
	color: var(--color-tone-red);
}
</style>
