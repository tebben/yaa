<script lang="ts">
import { type IssueSummary, issueLabel } from "@yaa/contracts/issue-tracker";
import { IssueWorktreeButton } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import { type IssueFacet, isClosed } from "../issues.ts";
import IssueIcon from "./IssueIcon.svelte";

// One issue of the overview on one line: state, key and title, labels and
// who has it. A click or Enter on the row opens its details; only the button
// at the end starts or opens its worktree. Labels and the person narrow the
// list.
let {
	issue,
	worktree,
	fresh = false,
	menu,
	onopen,
	onact,
	ontoggle,
}: {
	issue: IssueSummary;
	worktree: { branch: string } | undefined;
	// New issue just created it: the row is tinted for a moment.
	fresh?: boolean;
	// Its context menu, which offers Run a workflow….
	menu: Attachment<HTMLElement>;
	onopen: () => void;
	onact: () => void;
	ontoggle: (facet: IssueFacet, value: string) => void;
} = $props();
</script>

<li
	class={["row yaa-row", fresh && "fresh"]}
	data-issue={issue.key}
	{@attach menu}
>
	<IssueIcon closed={isClosed(issue)} class="size-4" />
	<button type="button" class="open" data-row data-nav-primary onclick={onopen}>
		<span class="key">{issueLabel(issue.key)}</span>
		<span class="title">{issue.title}</span>
	</button>
	<span class="labels">
		{#each issue.labels as label (label)}
			<button
				type="button"
				class="label"
				title={`Only ${label}`}
				onclick={() => ontoggle("label", label)}
			>
				{label}
			</button>
		{/each}
	</span>
	<span class="person">
		{#if issue.assignee}
			<button
				type="button"
				title={`Only ${issue.assignee}'s`}
				onclick={() => ontoggle("assignee", issue.assignee ?? "")}
			>
				{issue.assignee}
			</button>
		{/if}
	</span>
	<IssueWorktreeButton {worktree} {onact} />
</li>

<style>
.row {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 7rem) auto;
	align-items: center;
	gap: var(--spacing-3);
	min-height: calc(var(--spacing-control) + var(--spacing-2));
	padding: 0 var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	transition: background-color 600ms;
}
.fresh {
	background: var(--color-accent-soft);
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
.labels button,
.person button,
.row :global([data-action]) {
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
.labels {
	display: flex;
	gap: var(--spacing-1);
	max-width: 14rem;
	min-width: 0;
	overflow: hidden;
}
.label {
	flex: none;
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: 18px;
}
.label:hover {
	color: var(--color-text);
}
.person {
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: right;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.person button:hover {
	color: var(--color-text);
	text-decoration: underline;
}
/* Narrower, the labels and the person go so the title keeps its room. */
@container (max-width: 720px) {
	.row {
		grid-template-columns: auto minmax(0, 1fr) auto;
	}
	.labels,
	.person {
		display: none;
	}
}
@container (max-width: 540px) {
	.row {
		gap: var(--spacing-2);
	}
}
</style>
