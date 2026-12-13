<script lang="ts">
import { Play, Workflow } from "@lucide/svelte";
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { Button, IconButton } from "@yaa/ui";
import { onDestroy, untrack } from "svelte";
import BoardCard from "./BoardCard.svelte";
import { createBoard } from "./board.svelte.ts";

// The Workflows panel of the overview: a tab per workflow and All runs in
// the header with the Run button, then the board's columns.
let { panel }: ProjectPanelProps = $props();
const board = createBoard(untrack(() => panel));
onDestroy(board.dispose);
</script>

<div class="header" {@attach panel.header}>
	<span class="icon"><Workflow size={14} /></span>
	<span class="name">Workflows</span>
	<span class="tabs" role="tablist" aria-label="Boards">
		{#each board.tabs as tab (tab.id)}
			<button
				type="button"
				role="tab"
				class="tab"
				class:active={board.tab === tab.id}
				aria-selected={board.tab === tab.id}
				onclick={() => board.choose(tab.id)}
			>
				{tab.label}
				{#if tab.count > 0}
					<span class="count">{tab.count}</span>
				{/if}
			</button>
		{/each}
	</span>
	<span class="summary">{board.summary}</span>
	<IconButton icon={Play} label="Run a workflow" onclick={board.start} />
</div>

<section class="board" aria-label="Workflow runs">
	{#if !board.hasWorkflows && board.feed.loaded}
		<div class="empty">
			<p>
				No workflows in this project yet. Add one from a template in the
				Workflows section, or ask an agent to write one.
			</p>
			<Button onclick={() => panel.commands.run("workflows.addTemplate")}
				>Add a workflow</Button
			>
		</div>
	{:else}
		<div class="columns">
			{#each board.columns as column (column.id)}
				<section class="column" aria-label={column.title}>
					<h2 class="heading">
						{column.title}
						<span class="count">{column.runs.length}</span>
					</h2>
					{#each column.runs as run (run.id)}
						<BoardCard
							{run}
							now={board.now}
							onopen={() => run.worktree && board.openWorktree(run.worktree)}
						/>
					{/each}
				</section>
			{/each}
		</div>
	{/if}
	{#if board.feed.problem}
		<p class="problem" role="alert">{board.feed.problem}</p>
	{/if}
</section>

<style>
.header {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2_5);
	min-width: 0;
	padding-left: var(--spacing-3);
}
.icon {
	display: flex;
	flex: none;
	color: var(--color-text-muted);
}
.name {
	flex: none;
	font-weight: var(--font-weight-medium);
}
.tabs {
	display: flex;
	gap: var(--spacing-0_5);
	min-width: 0;
	overflow: hidden;
}
.tab {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-control);
	padding: 0 var(--spacing-2);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	outline-color: var(--color-focus);
}
.tab:hover {
	background: var(--color-hover);
	color: var(--color-text);
}
.tab.active {
	background: var(--color-selection);
	color: var(--color-text);
}
.count {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.summary {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.board {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.columns {
	display: grid;
	flex: 1;
	grid-auto-columns: minmax(11rem, 1fr);
	grid-auto-flow: column;
	gap: var(--spacing-2);
	min-height: 0;
	padding: var(--spacing-3);
	overflow: auto;
}
.column {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	min-width: 0;
}
.heading {
	display: flex;
	gap: var(--spacing-1_5);
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}
.empty {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: var(--spacing-3);
	padding: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.empty p {
	margin: 0;
}
.problem {
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
