<script lang="ts">
import Archive from "@lucide/svelte/icons/archive";
import ArchiveRestore from "@lucide/svelte/icons/archive-restore";
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Trash2 from "@lucide/svelte/icons/trash-2";
import {
	type RequestBadge as RequestBadgeInfo,
	requestLabel,
} from "@yaa/contracts/change-requests";
import type { Worktree } from "@yaa/contracts/projects";
import { Icon, RequestBadge } from "@yaa/ui";
import RowAction from "./RowAction.svelte";

// A project's archived worktrees, below its worktrees and folded away at
// first (docs/spec/02-worktrees.md), each with its change request, which is
// what you go by when cleaning up. Selecting one restores it.
let {
	archived,
	shown,
	isBusy,
	badgeOf,
	ontoggle,
	onrestore,
	ondelete,
}: {
	archived: readonly Worktree[];
	shown: boolean;
	isBusy: (id: string) => boolean;
	badgeOf: (worktree: Worktree) => RequestBadgeInfo | undefined;
	ontoggle: () => void;
	onrestore: (worktree: string) => void;
	ondelete: (worktree: string) => void;
} = $props();
</script>

<li>
	<button
		type="button"
		class="yaa-row flex h-control w-full cursor-pointer items-center gap-1.5 pr-2.5 text-left text-xs text-text-muted outline-none hover:text-text"
		aria-expanded={shown}
		onclick={ontoggle}
	>
		<span class="flex w-graph shrink-0 justify-end pr-0.5">
			<Icon icon={shown ? ChevronDown : ChevronRight} class="size-3.5" />
		</span>
		<Icon icon={Archive} class="size-3.5 shrink-0" />
		<span class="flex items-baseline gap-1.5">
			<span>Archived</span>
			<span class="font-mono text-xs leading-none tabular-nums"
				>{archived.length}</span
			>
		</span>
	</button>
</li>
{#if shown}
	{#each archived as worktree (worktree.id)}
		{@const busy = isBusy(worktree.id)}
		{@const badge = badgeOf(worktree)}
		<li class="yaa-row group flex h-control items-center gap-1.5 pr-2.5">
			<button
				type="button"
				class="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-mono text-sm text-text-muted outline-none disabled:cursor-default"
				title="{worktree.path}, archived: select to restore"
				disabled={busy}
				onclick={() => onrestore(worktree.id)}
			>
				<span class="w-graph shrink-0"></span>
				<span class="truncate">{worktree.branch}</span>
			</button>
			{#if badge}
				<span
					class={["flex shrink-0", !busy && "group-hover:hidden"]}
					title="#{badge.number}, {requestLabel(badge)}"
				>
					<RequestBadge {badge} />
				</span>
			{/if}
			{#if !busy}
				<div class="hidden group-hover:flex">
					<RowAction
						icon={ArchiveRestore}
						label="Restore {worktree.branch}"
						onclick={() => onrestore(worktree.id)}
					/>
					<RowAction
						icon={Trash2}
						label="Delete {worktree.branch}"
						onclick={() => ondelete(worktree.id)}
					/>
				</div>
			{/if}
		</li>
	{/each}
{/if}
