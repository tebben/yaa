<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import Plus from "@lucide/svelte/icons/plus";
import { type IssueSummary, issueLabel } from "@yaa/contracts/issue-tracker";
import { Button, Icon } from "@yaa/ui";
import { isClosed } from "../issues.ts";
import IssueIcon from "./IssueIcon.svelte";

// One issue of the overview: what it is, who has it, its labels, and what a
// click does: opens its worktree, or starts one. The labels and the people
// narrow the list.
let {
	issue,
	worktree,
	onact,
	ontoggle,
}: {
	issue: IssueSummary;
	worktree: { branch: string } | undefined;
	onact: () => void;
	ontoggle: (facet: "label" | "assignee" | "author", value: string) => void;
} = $props();
</script>

<li class="row">
	<IssueIcon closed={isClosed(issue)} class="size-4" />
	<span class="what">
		<span class="title">{issue.title}</span>
		<span class="meta">
			<span class="mono">{issueLabel(issue.key)}</span>
			{#if issue.author}
				·
				<button
					type="button"
					onclick={() => ontoggle("author", issue.author ?? "")}
				>
					{issue.author}
				</button>
			{/if}
			{#if issue.assignee}
				→
				<button
					type="button"
					onclick={() => ontoggle("assignee", issue.assignee ?? "")}
				>
					{issue.assignee}
				</button>
			{/if}
		</span>
	</span>
	<span class="labels">
		{#each issue.labels as label (label)}
			<button
				type="button"
				class="label"
				onclick={() => ontoggle("label", label)}
			>
				{label}
			</button>
		{/each}
	</span>
	<span class="action" data-action>
		<Button
			variant={worktree ? "ghost" : "default"}
			title={worktree ? "Open the worktree" : "Start a worktree from the issue"}
			onclick={onact}
		>
			<Icon icon={worktree ? GitBranch : Plus} class="size-3.5" />
			<span class="words">{worktree ? worktree.branch : "New worktree"}</span>
		</Button>
	</span>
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
.what {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.title,
.meta,
.words {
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
.labels {
	display: flex;
	gap: var(--spacing-1);
	min-width: 0;
	overflow: hidden;
}
.label {
	flex: none;
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-3xs);
	line-height: 18px;
}
.label:hover {
	color: var(--color-text);
}
.action {
	display: flex;
	justify-content: flex-end;
	min-width: 0;
	max-width: 12rem;
}
.action :global(button) {
	max-width: 100%;
}
/* Narrow: the labels go, and the button is its icon. */
@container issues (max-width: 540px) {
	.row {
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: var(--spacing-2);
	}
	.labels,
	.action .words {
		display: none;
	}
}
</style>
