<script lang="ts">
import Archive from "@lucide/svelte/icons/archive";
import {
	type RequestBadge as RequestBadgeInfo,
	requestLabel,
} from "@yaa/contracts/change-requests";
import { type IssueRef, issueLabel } from "@yaa/contracts/issue-tracker";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { RequestBadge } from "@yaa/ui";
import { stateBadges, stateHint } from "../worktree-state.ts";
import BranchGraph from "./BranchGraph.svelte";
import RowAction from "./RowAction.svelte";

// A worktree in the project tree: its node in the branch graph, its branch
// and the key of the issue it was started from. The main checkout is marked as the default branch and cannot be
// finished. A worktree under way, being created or finished, cannot be
// selected.
let {
	branch,
	menuTarget,
	title,
	main,
	last,
	selected,
	busy,
	state,
	badge,
	issue,
	onselect,
	onfinish,
}: {
	branch: string;
	// What its context menu acts on; a worktree being made has none.
	menuTarget?: { project: string; worktree: string } | undefined;
	title: string;
	main: boolean;
	last: boolean;
	selected: boolean;
	busy: boolean;
	state?: WorktreeState;
	// The worktree's change request, if it has one.
	badge?: RequestBadgeInfo | undefined;
	// The issue the worktree was started from, if it was.
	issue?: IssueRef | undefined;
	onselect?: () => void;
	onfinish?: (() => void) | undefined;
} = $props();
</script>

<li
	class={[
		"yaa-row group flex h-control items-center gap-1.5 pr-2.5",
		selected && "yaa-row-selected",
	]}
>
	<button
		type="button"
		class={[
			"flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-mono text-sm outline-none disabled:cursor-default",
			selected ? "text-text" : "text-text-soft",
			busy && "text-text-muted",
		]}
		title={state ? `${title}, ${stateHint(state)}` : title}
		disabled={busy || onselect === undefined}
		aria-current={selected || undefined}
		data-focus-entry={selected ? "" : undefined}
		data-menu-project={menuTarget?.project}
		data-menu-worktree={menuTarget?.worktree}
		data-menu-main={menuTarget && main ? "" : undefined}
		onclick={onselect}
	>
		<BranchGraph {last} {busy} state={state ?? "idle"} />
		{#if state}
			<span class="sr-only">{stateBadges[state].label}:</span>
		{/if}
		<!-- Two fonts on one baseline, which centring each would not give. The
		     smaller one has no line height, so the branch stays where it is. -->
		<span class="flex min-w-0 flex-1 items-baseline gap-2">
			<span class="truncate">{branch}</span>
			{#if issue}
				<span
					class="ml-auto shrink-0 text-xs leading-none text-text-muted"
					title="Started from {issueLabel(issue.key)}: {issue.title}"
					>{issueLabel(issue.key)}</span
				>
			{/if}
			{#if main}
				<span class="ml-auto font-sans text-xs leading-none text-text-muted"
					>default</span
				>
			{/if}
		</span>
	</button>
	{#if !main}
		{#if badge}
			<!-- A flex box, so the badge is not set on a line of text. -->
			<span
				class={["flex shrink-0", onfinish && !busy && "group-hover:hidden"]}
				title="#{badge.number}, {requestLabel(badge)}"
			>
				<RequestBadge {badge} />
			</span>
		{/if}
		{#if onfinish && !busy}
			<div class="hidden group-hover:flex">
				<RowAction icon={Archive} label="Finish {branch}" onclick={onfinish} />
			</div>
		{/if}
	{/if}
</li>
