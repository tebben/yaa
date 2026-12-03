<script lang="ts">
import type { JiraIssueSummary } from "@yaa/contracts/jira";
import { IssueWorktreeButton } from "@yaa/ui";
import type { Facet } from "../board.ts";
import StatusPill from "./StatusPill.svelte";
import TypeIcon from "./TypeIcon.svelte";

// One ticket of the list: what it is, who has it and in which sprint, its
// status, and what a click does: opens its worktree, or starts one. The
// type, person and sprint narrow the list.
let {
	ticket,
	worktree,
	onact,
	ontoggle,
}: {
	ticket: JiraIssueSummary;
	worktree: { branch: string } | undefined;
	onact: () => void;
	ontoggle: (facet: Facet, value: string) => void;
} = $props();
</script>

<li class="row">
	<button
		type="button"
		class="type"
		title={`Only ${ticket.issueType}s`}
		onclick={() => ontoggle("issueType", ticket.issueType)}
	>
		<TypeIcon type={ticket.issueType} />
	</button>
	<span class="what">
		<span class="title">{ticket.title}</span>
		<span class="meta">
			<span class="mono">{ticket.key}</span>
			{#if ticket.assignee}
				→
				<button
					type="button"
					onclick={() => ontoggle("assignee", ticket.assignee ?? "")}
				>
					{ticket.assignee}
				</button>
			{/if}
			{#if ticket.sprint}
				·
				<button
					type="button"
					onclick={() => ontoggle("sprint", ticket.sprint ?? "")}
				>
					{ticket.sprint}
				</button>
			{/if}
		</span>
	</span>
	<span class="status"
		><StatusPill name={ticket.state} category={ticket.stateCategory} /></span
	>
	<IssueWorktreeButton {worktree} {onact} />
</li>

<style>
.row {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) auto auto;
	align-items: center;
	gap: var(--spacing-3);
	min-height: calc(var(--spacing-control) + var(--spacing-3));
	padding: var(--spacing-1_5) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.row:hover {
	background: var(--color-hover);
}
.type {
	display: flex;
	outline-color: var(--color-focus);
}
.what {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.title,
.meta {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.title {
	color: var(--color-text);
}
.meta {
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
.meta button:hover {
	color: var(--color-text);
	text-decoration: underline;
}
.mono {
	font-family: var(--font-mono);
}
/* Narrow: the status goes; the board shows it better. */
@container (max-width: 540px) {
	.row {
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: var(--spacing-2);
	}
	.status {
		display: none;
	}
}
</style>
