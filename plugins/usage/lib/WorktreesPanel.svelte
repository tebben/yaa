<script lang="ts">
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { Segmented } from "@yaa/ui";
import { untrack } from "svelte";
import { RANGE_OPTIONS } from "./overview.ts";
import WorktreeDetailsModal from "./WorktreeDetailsModal.svelte";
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
	<div class="body">
		<div class="sheet">
			<div class="columns" aria-hidden="true">
				<span></span><span>Worktree</span><span>Request</span>
				<span class="right">Time</span><span class="right">Input</span>
				<span class="right">Output</span><span class="right">Total</span>
				<span class="right">Cost</span>
			</div>
			<ul {@attach wt.attachList}>
				{#each wt.rows as row (row.id)}
					<li>
						<WorktreeRow
							{row}
							request={wt.requestOf(row)}
							onselect={wt.select}
						/>
					</li>
				{/each}
			</ul>
			{#if wt.hasUsage}
				<div class="total">
					<span></span>
					<span>Project total</span>
					<span></span>
					<WorktreeUsageCells usage={wt.total} />
				</div>
				{#if wt.total.unpriced}
					<p class="note">* no price for some of the models</p>
				{/if}
			{/if}
		</div>
	</div>
	{#if wt.problem}
		<p class="problem" role="alert">{wt.problem}</p>
	{/if}
</section>

{#if wt.details}
	<WorktreeDetailsModal
		details={wt.details}
		onclose={wt.close}
		onopen={wt.openSelected}
	/>
{/if}

<style>
.worktrees {
	--wt-columns: 0.5rem minmax(10rem, 1fr) minmax(8rem, 11rem) repeat(5, 4.5rem);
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
.body {
	flex: 1;
	min-height: 0;
	overflow: auto;
}
.sheet {
	min-width: 40rem;
}
.columns,
.total {
	display: grid;
	grid-template-columns: var(--wt-columns);
}
.columns {
	height: var(--spacing-control);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.total {
	min-height: calc(var(--spacing-control) + var(--spacing-3));
	padding-block: var(--spacing-1_5);
	border-top: 1px solid var(--color-border-strong);
	color: var(--color-text);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.right {
	text-align: right;
}
.note,
.problem {
	padding: var(--spacing-2) var(--spacing-3);
	font-size: var(--text-xs);
}
.note {
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
}
</style>
