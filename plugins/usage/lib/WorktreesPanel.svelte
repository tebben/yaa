<script lang="ts">
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { Segmented } from "@yaa/ui";
import { untrack } from "svelte";
import { RANGE_OPTIONS } from "./overview.ts";
import WorktreeRow from "./WorktreeRow.svelte";
import WorktreeUsageCells from "./WorktreeUsageCells.svelte";
import { createWorktreesPanel } from "./worktrees-panel.svelte.ts";

let { panel }: ProjectPanelProps = $props();
const wt = createWorktreesPanel(untrack(() => panel));
</script>

<section class="worktrees" aria-label="Worktrees">
	<div class="bar">
		<span class="summary">{wt.summary}</span>
		<Segmented
			value={wt.range}
			options={RANGE_OPTIONS}
			label="Time range"
			onchange={wt.setRange}
		/>
	</div>
	<div class="columns" aria-hidden="true">
		<span>Worktree</span><span>State</span><span>Request</span
		><span class="right">Agent time</span><span class="right">Tokens</span>
	</div>
	<div class="body">
		<ul {@attach wt.attachList}>
			{#each wt.rows as row (row.id)}
				<li>
					<WorktreeRow {row} request={wt.requestOf(row)} onopen={wt.open} />
				</li>
			{/each}
		</ul>
		{#if wt.hasUsage}
			<div class="total">
				<span>Project total</span>
				<span class="muted">—</span>
				<span class="muted">—</span>
				<WorktreeUsageCells usage={wt.total} />
			</div>
		{/if}
	</div>
	{#if wt.problem}
		<p class="problem" role="alert">{wt.problem}</p>
	{/if}
</section>

<style>
.worktrees {
	--wt-columns: minmax(0, 1fr) 8.5rem 8rem 5.5rem 6rem;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.bar,
.columns,
.total {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: 0 var(--spacing-3);
}
.bar {
	flex: none;
	justify-content: space-between;
	min-height: var(--spacing-panel-header);
	padding-block: var(--spacing-1);
	border-bottom: 1px solid var(--color-border);
}
.summary {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.columns,
.total {
	display: grid;
	grid-template-columns: var(--wt-columns);
}
.columns {
	flex: none;
	height: var(--spacing-control);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	letter-spacing: 0.04em;
	text-transform: uppercase;
}
.body {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}
.total {
	min-height: calc(var(--spacing-control) + var(--spacing-3));
	padding-block: var(--spacing-1_5);
	color: var(--color-text);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.right {
	text-align: right;
}
.muted {
	color: var(--color-text-muted);
}
.problem {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
