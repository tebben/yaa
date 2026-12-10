<script lang="ts">
import type { JiraIssueSummary } from "@yaa/contracts/jira";
import type { Facet, StatusGroup } from "../board.ts";
import TicketCard from "./TicketCard.svelte";

// The tickets in a column per status, in the order of the status categories.
let {
	columns,
	onopen,
	onact,
	ontoggle,
}: {
	columns: readonly (StatusGroup & {
		rows: {
			ticket: JiraIssueSummary;
			worktree: { id: string; branch: string } | undefined;
			fresh: boolean;
		}[];
	})[];
	onopen: (key: string) => void;
	onact: (row: {
		ticket: JiraIssueSummary;
		worktree?: { id: string } | undefined;
	}) => void;
	ontoggle: (facet: Facet, value: string) => void;
} = $props();
</script>

<div class="board">
	{#each columns as column (column.name)}
		<section class="column" aria-label={column.name} data-nav-column>
			<h3>
				<span class={["dot", column.category]}></span>
				{column.name}
				<span class="count">{column.rows.length}</span>
			</h3>
			<ul>
				{#each column.rows as row (row.ticket.key)}
					<TicketCard
						ticket={row.ticket}
						worktree={row.worktree}
						fresh={row.fresh}
						onopen={() => onopen(row.ticket.key)}
						onact={() => onact(row)}
						{ontoggle}
					/>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="note">Every status is switched off.</p>
	{/each}
</div>

<style>
.board {
	display: flex;
	flex: 1;
	gap: var(--spacing-2);
	min-height: 0;
	padding: var(--spacing-3);
	overflow: auto hidden;
}
.column {
	display: flex;
	flex: 1 0 15rem;
	flex-direction: column;
	gap: var(--spacing-2);
	max-width: 22rem;
	min-width: 0;
	min-height: 0;
}
h3 {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
	letter-spacing: 0.04em;
}
.dot {
	width: 6px;
	height: 6px;
	border-radius: 50%;
	background: var(--color-text-muted);
}
.dot.in-progress {
	background: var(--color-tone-blue);
}
.dot.done {
	background: var(--color-tone-green);
}
.count {
	font-family: var(--font-mono);
	color: var(--color-text-muted);
}
ul {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2);
	min-height: 0;
	overflow: hidden auto;
}
.note {
	color: var(--color-text-muted);
}
</style>
