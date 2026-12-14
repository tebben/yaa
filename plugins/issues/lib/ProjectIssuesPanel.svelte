<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import Search from "@lucide/svelte/icons/search";
import X from "@lucide/svelte/icons/x";
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { Icon, IconButton, IssueAbsence, Segmented, TextField } from "@yaa/ui";
import { untrack } from "svelte";

import IssueDetails from "./IssueDetails.svelte";
import IssueRow from "./IssueRow.svelte";
import { createProjectIssues } from "./project-issues.svelte.ts";

// The project's issues of its tracker: open or closed, with the host's counts,
// narrowed by text or by what a row's label or person names. A row opens the
// issue's details; its button starts a worktree from the issue, or opens the
// one that has it.
let { panel }: ProjectPanelProps = $props();
const issues = createProjectIssues(untrack(() => panel));
const options = $derived([
	{ value: "open", label: `Open ${issues.counts?.open ?? ""}`.trim() },
	{ value: "closed", label: `Closed ${issues.counts?.closed ?? ""}`.trim() },
]);
const facets = $derived(
	(["label", "assignee"] as const).flatMap((facet) => {
		const value = issues.filter[facet];
		return value === undefined ? [] : [{ facet, value }];
	}),
);
</script>

<section class="issues" aria-label="Issues">
	{#if issues.absence?.kind === "loading"}
		<p class="note">Reading the issues…</p>
	{:else if issues.absence}
		<IssueAbsence
			absence={issues.absence}
			trackers={issues.trackers}
			onpick={issues.chooseTracker}
			onchoose={issues.choose}
			onsignin={issues.signIn}
		/>
	{:else}
		<div class="bar">
			<Segmented
				value={issues.state}
				{options}
				label="Which issues"
				onchange={issues.setState}
			/>
			{#each facets as { facet, value } (facet)}
				<button
					type="button"
					class="facet"
					aria-label={`Stop filtering by ${facet} ${value}`}
					onclick={() => issues.clear(facet)}
				>
					{value}
					<Icon icon={X} class="size-3" />
				</button>
			{/each}
			<span class="filter">
				<TextField
					icon={Search}
					placeholder="Filter"
					aria-label="Filter the issues"
					bind:value={
						() => issues.filter.query,
						(text) => (issues.query = text ?? "")
					}
				/>
			</span>
			<IconButton
				icon={Plus}
				label="New issue"
				shortcut={panel.commands.keysFor("issue.new")}
				onclick={issues.newIssue}
			/>
		</div>
		<ul>
			{#each issues.rows as row (row.issue.key)}
				<IssueRow
					issue={row.issue}
					worktree={row.worktree}
					fresh={row.fresh}
					menu={issues.rowMenu}
					onopen={() => issues.open(row.issue.key)}
					onact={() => issues.act(row)}
					ontoggle={issues.toggle}
				/>
			{:else}
				<li class="note">No {issues.state} issues here.</li>
			{/each}
		</ul>
		{#if issues.problem}
			<p class="problem" role="alert">{issues.problem}</p>
		{/if}
	{/if}
	{#if issues.opened}
		{#key issues.opened.key}
			<IssueDetails
				{panel}
				issueKey={issues.opened.key}
				worktree={issues.opened.worktree}
				onact={issues.actOnOpened}
				onclose={issues.close}
			/>
		{/key}
	{/if}
</section>

<style>
.issues {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	container: issues / inline-size;
}
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.filter {
	flex: 1;
	min-width: 0;
	margin-left: auto;
	max-width: 14rem;
}
.facet {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	max-width: 10rem;
	height: var(--spacing-control);
	padding: 0 var(--spacing-2);
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-selection);
	color: var(--color-text);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
	outline-color: var(--color-focus);
}
ul {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}
.note,
.problem {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
