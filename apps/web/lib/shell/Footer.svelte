<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import type { BranchStatus } from "@yaa/contracts/projects";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { Button, Icon } from "@yaa/ui";
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { UpdateNotice } from "../../update-notice.ts";
import { stateBadges } from "../worktree-state.ts";
import { stoppedText } from "./stopped-text.ts";

// Core info for the selected project: the branch checked out, how far it is
// ahead of and behind its upstream, and the uncommitted changes, followed by
// the plugins' items. At the right, the last failure, such as an unreachable
// core or a command that failed, then news, such as of an update, and the
// open worktree's state.
let {
	status,
	state,
	message,
	notice,
	onaction,
	region,
	items,
}: {
	status: BranchStatus | undefined;
	state: WorktreeState | undefined;
	message: string | undefined;
	notice: UpdateNotice | undefined;
	onaction: (command: string) => void;
	region: Attachment<HTMLElement>;
	items: Snippet;
} = $props();
</script>

<footer
	{@attach region}
	class="yaa-focus-region col-span-2 col-start-1 row-start-3 flex h-footer items-center gap-4 border-t border-border bg-chrome px-3 text-sm text-text-muted"
>
	{#if status}
		<span class="flex min-w-0 items-center gap-1.5">
			<Icon icon={GitBranch} class="size-3.5" />
			<span class="truncate font-mono">{status.branch ?? "detached"}</span>
		</span>
		{#if status.upstream}
			<span class="font-mono" title="Ahead of and behind {status.upstream}"
				>↑{status.ahead} ↓{status.behind}</span
			>
		{/if}
		{#if status.operation || status.conflicts > 0}
			<span class="text-state-attention">{stoppedText(status)}</span>
		{/if}
		<span>
			{status.changes === 0
				? "No changes"
				: `${status.changes} ${status.changes === 1 ? "change" : "changes"}`}
		</span>
	{/if}
	{@render items()}
	<span class="ml-auto truncate text-state-error">{message}</span>
	{#if notice}
		{@const action = notice.action}
		<span class="flex min-w-0 items-center gap-1.5">
			<span class="truncate" title={notice.text}>{notice.text}</span>
			{#if action}
				<Button variant="ghost" onclick={() => onaction(action.command)}>
					{action.label}
				</Button>
			{/if}
		</span>
	{/if}
	{#if state}
		{@const badge = stateBadges[state]}
		<span class={["flex shrink-0 items-center gap-1.5", badge.text]}>
			<svg class="size-2" viewBox="0 0 8 8" aria-hidden="true">
				<circle class={badge.fill} cx="4" cy="4" r="4" />
			</svg>
			{badge.label}
		</span>
	{/if}
</footer>
