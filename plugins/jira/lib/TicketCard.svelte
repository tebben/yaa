<script lang="ts">
import type { JiraIssueSummary } from "@yaa/contracts/jira";
import { IssueWorktreeButton } from "@yaa/ui";
import type { Facet } from "../board.ts";
import TypeIcon from "./TypeIcon.svelte";

// One ticket of the board: its type and key, the title, who has it. A click
// or Enter on the card opens its details; only the button at its foot starts
// or opens its worktree.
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
	// New issue just created it: the card is tinted for a moment.
	fresh?: boolean;
	onopen: () => void;
	onact: () => void;
	ontoggle: (facet: Facet, value: string) => void;
} = $props();
</script>

<li class={["card", fresh && "fresh"]} data-nav-row>
	<span class="head">
		<button
			type="button"
			class="above"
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
	<button type="button" class="open" data-row data-nav-primary onclick={onopen}>
		<span class="title">{ticket.title}</span>
	</button>
	<span class="foot">
		<span class="who">
			{#if ticket.assignee}
				<button
					type="button"
					class="above"
					onclick={() => ontoggle("assignee", ticket.assignee ?? "")}
				>
					{ticket.assignee}
				</button>
			{:else}
				Unassigned
			{/if}
		</span>
		<span class="above"><IssueWorktreeButton {worktree} {onact} /></span>
	</span>
</li>

<style>
.card.fresh {
	background: var(--color-accent-soft);
}
.card {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	transition: background-color 600ms;
}
.card:hover,
.card:has(.open:focus-visible) {
	background: var(--color-hover);
}
.card:has(.open:focus-visible) {
	border-color: var(--color-focus);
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
/* The whole card is the title's button; the other buttons sit above it. */
.open {
	text-align: left;
	outline: none;
}
.open::before {
	content: "";
	position: absolute;
	inset: 0;
}
.above {
	position: relative;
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
