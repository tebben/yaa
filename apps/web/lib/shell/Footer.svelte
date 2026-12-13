<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import type { FooterSide } from "@yaa/contracts/plugin-manifest";
import type { BranchStatus } from "@yaa/contracts/projects";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { Button, Icon } from "@yaa/ui";
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { UpdateNotice } from "../../update-notice.ts";
import StateGlyph from "../StateGlyph.svelte";
import { stateBadges, stateHint } from "../worktree-state.ts";
import { holdWhileOver } from "./hold-while-over.ts";
import { stoppedText } from "./stopped-text.ts";

// Laid out as VS Code's status bar is. At the left, what is being worked on:
// the selected project's git status as one group (the branch checked out, how
// far it is ahead of and behind its upstream, and the uncommitted changes,
// which show the Git panel full screen),
// then the plugins' items for that side. At the right, status: a failure,
// such as an unreachable core or a command that failed, news, such as of an
// update, the plugins' items, what waits on you elsewhere and the open
// worktree's state.
let {
	status,
	state,
	waiting,
	failure,
	notice,
	onholdnotice,
	onaction,
	onpeek,
	region,
	floor,
	items,
}: {
	status: BranchStatus | undefined;
	state: WorktreeState | undefined;
	// The worktrees waiting on you but the open one, and the most urgent state.
	waiting: { count: number; state?: WorktreeState | undefined };
	failure: Snippet;
	notice: UpdateNotice | undefined;
	// The pointer or focus is on the notice, or has left it.
	onholdnotice: (held: boolean) => void;
	onaction: (command: string) => void;
	// Shows the open worktree's panel of the kind full screen, for a look.
	onpeek: (kind: string) => void;
	region: Attachment<HTMLElement>;
	// Keeps the floor scenes stand on at the footer's top.
	floor: Attachment<HTMLElement>;
	items: Snippet<[FooterSide]>;
} = $props();
</script>

<footer
	{@attach region}
	{@attach floor}
	class="yaa-focus-region col-span-2 col-start-1 row-start-3 flex h-footer min-w-0 items-center gap-4 overflow-hidden border-t border-border/70 bg-chrome px-3 text-xs text-text-muted"
>
	{#if status}
		<span class="flex min-w-0 gap-2.5">
			<span class="flex min-w-0">
				<Icon icon={GitBranch} />
				<span class="truncate">{status.branch ?? "detached"}</span>
			</span>
			{#if status.upstream}
				<span
					class="shrink-0 tabular-nums"
					title="Ahead of and behind {status.upstream}"
					>↑{status.ahead} ↓{status.behind}</span
				>
			{/if}
			<button
				type="button"
				class="shrink-0 cursor-pointer rounded-control tabular-nums outline-focus focus-visible:outline-1"
				title="Show the Git panel full screen"
				onclick={() => onpeek("git")}
			>
				{status.changes === 0
					? "No changes"
					: `${status.changes} ${status.changes === 1 ? "change" : "changes"}`}
			</button>
			{#if status.operation || status.conflicts > 0}
				<span class="shrink-0 text-state-attention">{stoppedText(status)}</span>
			{/if}
		</span>
	{/if}
	{@render items("left")}
	<!-- Takes only the room left over, so a long failure never squeezes the
	     branch or the plugins' items. -->
	<span class="flex min-w-0 flex-1 justify-end">{@render failure()}</span>
	{#if notice}
		{@const action = notice.action}
		<span
			class="flex min-w-0 items-center gap-1.5"
			{@attach holdWhileOver(onholdnotice)}
		>
			<span class="truncate" title={notice.text}>{notice.text}</span>
			{#if action}
				<Button variant="ghost" onclick={() => onaction(action.command)}>
					{action.label}
				</Button>
			{/if}
		</span>
	{/if}
	{@render items("right")}
	{#if waiting.count > 0 && waiting.state}
		{@const urgent = waiting.state}
		<button
			type="button"
			class={[
				"flex shrink-0 cursor-pointer rounded-control outline-focus focus-visible:outline-1",
				stateBadges[urgent].text,
			]}
			title="{waiting.count} waiting on you. Click to switch worktree."
			onclick={() => onaction("worktree.switch")}
		>
			<StateGlyph state={urgent} />
			{waiting.count} waiting
		</button>
	{/if}
	{#if state}
		{@const badge = stateBadges[state]}
		<button
			type="button"
			class={[
				"flex shrink-0 cursor-pointer rounded-control outline-focus focus-visible:outline-1",
				badge.text,
			]}
			title="{stateHint(state)}. Click to see every state."
			onclick={() => onaction("worktree.states")}
		>
			<StateGlyph {state} />
			{badge.label}
		</button>
	{/if}
</footer>

<style>
/* Every icon in the footer, a plugin's too, is placed from its text's baseline
   and is sized from the capitals, so the two round to the same pixels at any
   text size and display scale. Centred apart, they drift by up to a pixel. */
footer :global(:has(> svg)) {
	align-items: baseline;
	gap: var(--spacing-1);
}

footer :global(svg) {
	/* Down from the baseline, to sit between the centres of the capitals and
	   of the lowercase letters. */
	position: relative;
	top: var(--spacing-0_5);
	flex-shrink: 0;
	width: calc(round(1cap, 1px) + var(--spacing-0_5));
	height: calc(round(1cap, 1px) + var(--spacing-0_5));
}
</style>
