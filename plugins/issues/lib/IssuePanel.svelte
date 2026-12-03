<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { CommentBox, IssueAbsence, IssueComments, Markdown } from "@yaa/ui";
import { untrack } from "svelte";
import IssueEditor from "./IssueEditor.svelte";
import IssueHeader from "./IssueHeader.svelte";
import { createIssuePanel } from "./issue-panel.svelte.ts";

// The issue the worktree was started from: read it, send it to the chat,
// comment, close or reopen it, assign it and edit it
// (docs/spec/04-connectors.md).
let { panel }: PanelProps = $props();
const issues = createIssuePanel(untrack(() => panel));
const issue = $derived(issues.issue);
const absence = $derived(issues.absence);
</script>

<section class="issue" aria-label="Issue">
	{#if issue}
		<IssueHeader {issues} {issue} />
		<div class="body">
			{#if issues.editing}
				<IssueEditor {issues} />
			{:else}
				{#if issue.description.trim() !== ""}
					<Markdown text={issue.description} />
				{:else}
					<p class="muted">No description.</p>
				{/if}
				<IssueComments comments={issue.comments} />
			{/if}
		</div>
		{#if issues.problem}
			<p class="problem" role="alert">{issues.problem}</p>
		{/if}
		{#if !issues.editing}
			<CommentBox
				bind:value={() => issues.comment, (text) => (issues.comment = text)}
				busy={issues.busy}
				onpost={issues.postComment}
			/>
		{/if}
	{:else if absence?.kind === "loading"}
		<p class="muted note">Reading the issue…</p>
	{:else if absence}
		<IssueAbsence {absence} onsignin={issues.signIn} />
	{/if}
</section>

<style>
.issue {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-4);
	min-height: 0;
	padding: var(--spacing-3);
	overflow: hidden auto;
	font-size: var(--text-sm);
}
.muted {
	color: var(--color-text-muted);
}
.note {
	padding: var(--spacing-3);
}
.problem {
	flex: none;
	padding: var(--spacing-1_5) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
