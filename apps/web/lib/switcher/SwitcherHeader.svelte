<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { Kbd } from "@yaa/ui";
import type { SwitchMode } from "./switcher.svelte.ts";

// The switcher's top bar: mode tabs (Worktrees | Project overviews) with the
// waiting count badge, where you switch from, and the Tab hint.
let {
	mode,
	from,
	waiting,
	onmode,
}: {
	mode: SwitchMode | undefined;
	from: string | undefined;
	waiting: { count: number; state?: WorktreeState };
	onmode(next: SwitchMode): void;
} = $props();

const waitBadgeClass = $derived(
	waiting.state === "error"
		? "bg-state-error/15 text-state-error"
		: "bg-state-attention/15 text-state-attention",
);
</script>

<div
	class="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2"
>
	<div class="flex min-w-0 items-center gap-3">
		<div
			class="inline-flex shrink-0 items-center gap-0.5 rounded-control border border-border bg-menu p-0.5"
			role="tablist"
			aria-label="Switcher mode"
		>
			<button
				type="button"
				role="tab"
				tabindex="-1"
				aria-selected={mode === "worktree"}
				class="inline-flex h-row cursor-pointer items-center gap-1.5 rounded-chip px-2 text-sm font-medium text-text-muted hover:text-text-soft aria-selected:bg-selection aria-selected:text-text"
				onclick={() => onmode("worktree")}
			>
				Worktrees
				{#if waiting.count > 0}
					<span
						class={[
							"rounded-chip px-1 py-0.5 text-2xs leading-none font-semibold tabular-nums",
							waitBadgeClass,
						]}
						>{waiting.count}</span
					>
				{/if}
			</button>
			<button
				type="button"
				role="tab"
				tabindex="-1"
				aria-selected={mode === "project"}
				class="inline-flex h-row cursor-pointer items-center rounded-chip px-2 text-sm font-medium text-text-muted hover:text-text-soft aria-selected:bg-selection aria-selected:text-text"
				onclick={() => onmode("project")}
			>
				Project overviews
			</button>
		</div>
		{#if from}
			<span class="truncate text-sm text-text-muted"
				>from <span class="font-medium text-text-soft">{from}</span></span
			>
		{/if}
	</div>
	<span class="flex shrink-0 items-center gap-1.5 text-xs text-text-muted">
		<Kbd keys={["Tab"]} /> switch
	</span>
</div>
