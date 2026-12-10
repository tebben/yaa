<script lang="ts">
import type { JiraIssueSummary } from "@yaa/contracts/jira";
import { IssueWorktreeButton } from "@yaa/ui";
import type { Facet } from "../board.ts";
import StatusPill from "./StatusPill.svelte";
import TypeIcon from "./TypeIcon.svelte";

// One ticket of the list on one line: type, key and title, sprint, who has
// it and its status. A click or Enter on the row opens its details; only the
// button at the end starts or opens its worktree. The type, sprint and
// person narrow the list.
let {
	ticket,
	worktree,
	fresh = false,
	onopen,
	onact,
	ontoggle,
}: {
	ticket: JiraIssueSummary;
	worktree: { branch: string } | undefined;
	// New issue just created it: the row is tinted for a moment.
	fresh?: boolean;
	onopen: () => void;
	onact: () => void;
	ontoggle: (facet: Facet, value: string) => void;
} = $props();
</script>

<li class={["row yaa-row", fresh && "fresh"]}>
	<button
		type="button"
		class="type above"
		title={`Only ${ticket.issueType}s`}
		onclick={() => ontoggle("issueType", ticket.issueType)}
	>
		<TypeIcon type={ticket.issueType} />
	</button>
	<button type="button" class="open" data-row data-nav-primary onclick={onopen}>
		<span class="key">{ticket.key}</span>
		<span class="title">{ticket.title}</span>
	</button>
	<span class="note">
		{#if ticket.sprint}
			<button
				type="button"
				class="above"
				title={`Only ${ticket.sprint}`}
				onclick={() => ontoggle("sprint", ticket.sprint ?? "")}
			>
				{ticket.sprint}
			</button>
		{/if}
	</span>
	<span class="note">
		{#if ticket.assignee}
			<button
				type="button"
				class="above"
				title={`Only ${ticket.assignee}'s`}
				onclick={() => ontoggle("assignee", ticket.assignee ?? "")}
			>
				{ticket.assignee}
			</button>
		{/if}
	</span>
	<span class="status"
		><StatusPill name={ticket.state} category={ticket.stateCategory} /></span
	>
	<span class="above"><IssueWorktreeButton {worktree} {onact} /></span>
</li>

<style>
.row.fresh {
	background: var(--color-accent-soft);
}
.row {
	display: grid;
	grid-template-columns:
		auto minmax(0, 1fr) minmax(0, 6rem) minmax(0, 7rem)
		auto auto;
	align-items: center;
	gap: var(--spacing-3);
	min-height: calc(var(--spacing-control) + var(--spacing-2));
	padding: 0 var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.type {
	display: flex;
	outline-color: var(--color-focus);
}
.open {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
	min-width: 0;
	text-align: left;
	outline: none;
}
/* The whole row is the button's; the other buttons sit above it. */
.open::before {
	content: "";
	position: absolute;
	inset: 0;
}
.above {
	position: relative;
}
.key {
	flex: none;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.title {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.note {
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: right;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.note button:hover {
	color: var(--color-text);
	text-decoration: underline;
}
.status {
	display: flex;
	justify-content: flex-end;
}
/* Narrower, the sprint and person go so the title keeps its room; narrow,
   the status too: the board shows them better. */
@container (max-width: 720px) {
	.row {
		grid-template-columns: auto minmax(0, 1fr) auto auto;
	}
	.note {
		display: none;
	}
}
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
