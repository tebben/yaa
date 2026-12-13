<script lang="ts">
import Archive from "@lucide/svelte/icons/archive";
import Trash2 from "@lucide/svelte/icons/trash-2";
import {
	type RequestBadge as RequestBadgeInfo,
	requestLabel,
} from "@yaa/contracts/change-requests";
import { type IssueRef, issueLabel } from "@yaa/contracts/issue-tracker";
import {
	isWaiting,
	type RunLabel,
	type WorktreeState,
} from "@yaa/contracts/worktree-state";
import { RequestBadge } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import { stateBadges, stateHint } from "../worktree-state.ts";
import RowAction from "./RowAction.svelte";
import TreeGutter from "./TreeGutter.svelte";

// A worktree in the project tree: its node, its branch, the key of the issue
// it was started from, the stage of a workflow run going on in it, and how long it has been in its state. Its branch is
// in full text colour while it waits on you. The main checkout is marked as
// the default branch and cannot be archived or deleted. On hover a worktree
// offers Archive and Delete, which asks first. A worktree under way, being
// created, archived or deleted, cannot be selected.
let {
	branch,
	menu,
	title,
	main,
	selected,
	busy,
	state,
	age,
	run,
	badge,
	issue,
	onselect,
	onarchive,
	ondelete,
}: {
	branch: string;
	// Its context menu; a worktree being made has none.
	menu?: Attachment<HTMLElement> | undefined;
	title: string;
	main: boolean;
	selected: boolean;
	busy: boolean;
	state?: WorktreeState;
	// How long it has been in its state, such as "4m", when not idle.
	age?: string | undefined;
	// The workflow run going on in it: its stage, in the run's state colour.
	run?: RunLabel | undefined;
	// The worktree's change request, if it has one.
	badge?: RequestBadgeInfo | undefined;
	// The issue the worktree was started from, if it was.
	issue?: IssueRef | undefined;
	onselect?: () => void;
	onarchive?: (() => void) | undefined;
	ondelete?: (() => void) | undefined;
} = $props();
</script>

<li
	class={[
		"yaa-row group flex h-control items-center gap-1.5 pr-2.5",
		selected && "yaa-row-selected",
	]}
	{@attach menu}
>
	<button
		type="button"
		class={[
			"flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-mono text-sm outline-none disabled:cursor-default",
			selected || (state && isWaiting(state)) ? "text-text" : "text-text-soft",
			busy && "text-text-muted",
		]}
		title={state ? `${title}, ${stateHint(state)}` : title}
		disabled={busy || onselect === undefined}
		aria-current={selected || undefined}
		data-focus-entry={selected ? "" : undefined}
		onclick={onselect}
	>
		<TreeGutter {busy} state={state ?? "idle"} />
		{#if state}
			<span class="sr-only">{stateBadges[state].label}:</span>
		{/if}
		<!-- Two fonts on one baseline, which centring each would not give. The
		     smaller one has no line height, so the branch stays where it is. -->
		<span class="flex min-w-0 flex-1 items-baseline gap-2">
			<span class="truncate">{branch}</span>
			<span
				class="ml-auto flex shrink-0 items-baseline gap-2 text-xs leading-none"
			>
				{#if issue}
					<span
						class="text-text-muted"
						title="Started from {issueLabel(issue.key)}: {issue.title}"
						>{issueLabel(issue.key)}</span
					>
				{/if}
				{#if main}
					<span class="font-sans text-text-muted">default</span>
				{/if}
				{#if run}
					<span
						class={[
							"font-sans",
							stateBadges[run.state].text,
							onarchive && !busy && "group-hover:hidden",
						]}
						title="Workflow run: {run.label}"
						>{run.label}</span
					>
				{/if}
				{#if age && state}
					<span
						class={[
							"tabular-nums",
							stateBadges[state].text,
							onarchive && !busy && "group-hover:hidden",
						]}
						title={stateHint(state)}
						>{age}</span
					>
				{/if}
			</span>
		</span>
	</button>
	{#if badge && !main}
		<!-- A flex box, so the badge is not set on a line of text. -->
		<span
			class={["flex shrink-0", onarchive && !busy && "group-hover:hidden"]}
			title="#{badge.number}, {requestLabel(badge)}"
		>
			<RequestBadge {badge} />
		</span>
	{/if}
	{#if onarchive && !busy}
		<div class="hidden group-hover:flex">
			<RowAction icon={Archive} label="Archive {branch}" onclick={onarchive} />
			{#if ondelete}
				<RowAction icon={Trash2} label="Delete {branch}" onclick={ondelete} />
			{/if}
		</div>
	{/if}
</li>
