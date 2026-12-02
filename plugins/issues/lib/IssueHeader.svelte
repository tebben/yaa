<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import Send from "@lucide/svelte/icons/send";
import { type IssueDetail, issueLabel } from "@yaa/contracts/issue-tracker";
import { Button, Icon, IconButton, TextField } from "@yaa/ui";
import IssueIcon from "./IssueIcon.svelte";
import type { createIssuePanel } from "./issue-panel.svelte.ts";

// The issue in one glance: its title and state, who made and has it, its
// labels, and the few things to do with it.
let {
	issues,
	issue,
}: { issues: ReturnType<typeof createIssuePanel>; issue: IssueDetail } =
	$props();
</script>

<header class="summary">
	<div class="title">
		<IssueIcon closed={issues.closed} class="size-4" />
		<span class="name">{issue.title}</span>
		<span class={["pill", issues.closed ? "closed" : "open"]}
			>{issues.closed ? "Closed" : "Open"}</span
		>
	</div>
	<div class="meta">
		<span class="mono">{issueLabel(issue.key)}</span>
		{#if issue.author}
			<span aria-hidden="true">·</span>
			<span>opened by {issue.author}</span>
		{/if}
		{#each issue.labels as label (label)}
			<span class="label">{label}</span>
		{/each}
	</div>
	<div class="actions">
		<Button
			variant="primary"
			onclick={issues.send}
			title={issues.sent
				? "Sent to the chat"
				: "Ask the active chat's agent to work on it"}
		>
			<Icon icon={Send} class="size-3.5" />
			Work on it
		</Button>
		<Button onclick={issues.toggle} disabled={issues.busy}>
			{issues.closed ? "Reopen" : "Close"}
		</Button>
		<Button onclick={issues.startEdit} disabled={issues.editing}>Edit</Button>
		{#if issues.assigning}
			<form
				class="assign"
				onsubmit={(event) => {
					event.preventDefault();
					issues.assign();
				}}
			>
				<TextField
					placeholder="Username"
					aria-label="Assignee"
					bind:value={
						() => issues.assignee,
						(text) => (issues.assignee = text ?? "")
					}
				/>
				<Button type="submit" disabled={issues.busy}>Assign</Button>
				<Button variant="ghost" onclick={issues.cancelAssign}>Cancel</Button>
			</form>
		{:else}
			<Button
				variant="ghost"
				onclick={issues.startAssign}
				title="Change who has it"
			>
				{issue.assignee ? `Assigned to ${issue.assignee}` : "Unassigned"}
			</Button>
		{/if}
		<span class="end">
			<IconButton
				icon={ExternalLink}
				label="Open in the browser"
				shortcut={issues.shortcut("issues.issue.open")}
				onclick={issues.open}
			/>
		</span>
	</div>
</header>

<style>
.summary {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-1_5);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.title {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2);
}
.title :global(svg) {
	margin-top: var(--spacing-0_5);
}
.name {
	flex: 1;
	min-width: 0;
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	line-height: var(--leading-tight);
	overflow-wrap: anywhere;
}
.pill,
.label {
	flex: none;
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-3xs);
	font-weight: var(--font-weight-medium);
	line-height: 18px;
}
.pill.open {
	background: color-mix(in srgb, var(--color-tone-green) 14%, transparent);
	color: var(--color-tone-green);
}
.pill.closed {
	background: color-mix(in srgb, var(--color-tone-purple) 14%, transparent);
	color: var(--color-tone-purple);
}
.meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	padding-left: calc(var(--spacing-4) + var(--spacing-2));
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
.mono {
	font-family: var(--font-mono);
}
.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	padding-top: var(--spacing-1);
}
.assign {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}
.end {
	margin-left: auto;
}
</style>
