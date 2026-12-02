<script lang="ts">
import type { JiraIssueSummary } from "@yaa/contracts/jira";
import { IssueWorktreeButton } from "@yaa/ui";
import type { Facet } from "../board.ts";
import TypeIcon from "./TypeIcon.svelte";

// One ticket of the board: its type and key, the title, who has it, and what
// a click does: opens its worktree, or starts one.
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

<li class="card">
	<span class="head">
		<button
			type="button"
			title={`Only ${ticket.issueType}s`}
			onclick={() => ontoggle("issueType", ticket.issueType)}
		>
			<TypeIcon type={ticket.issueType} />
		</button>
		<span class="mono">{ticket.key}</span>
		{#if ticket.priority}
			<span class="priority">{ticket.priority}</span>
		{/if}
	</span>
	<span class="title">{ticket.title}</span>
	<span class="foot">
		<span class="who">
			{#if ticket.assignee}
				<button
					type="button"
					onclick={() => ontoggle("assignee", ticket.assignee ?? "")}
				>
					{ticket.assignee}
				</button>
			{:else}
				Unassigned
			{/if}
		</span>
		<IssueWorktreeButton {worktree} {onact} />
	</span>
</li>

<style>
.card {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
.card:hover {
	background: var(--color-hover);
}
.head,
.foot {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
}
.head button {
	display: flex;
	outline-color: var(--color-focus);
}
.mono {
	font-family: var(--font-mono);
}
.priority {
	margin-left: auto;
}
.title {
	display: -webkit-box;
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	overflow-wrap: anywhere;
}
.who {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.who button:hover {
	color: var(--color-text);
	text-decoration: underline;
}
</style>
