<script lang="ts">
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import GitBranch from "@lucide/svelte/icons/git-branch";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Button, Icon, IconButton } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The branch, where it stands against its upstream, and fetching.
let { git }: { git: GitPanelController } = $props();
const state = $derived(git.repo.state);
const upstream = $derived(state?.upstream);
// With changes to commit the foot's button commits, so pushing is here.
const pushHere = $derived(
	git.hasChanges && git.branch.step?.kind === "push" && upstream,
);
</script>

{#if state}
	<div class="bar">
		<Icon icon={GitBranch} class="size-3.5 shrink-0" />
		<span
			class="branch"
			title={upstream ? `Tracks ${upstream.name}` : "Not published"}
		>
			{state.branch ?? "detached"}
			{#if upstream}
				<span class="upstream">→ {upstream.name}</span>
			{/if}
		</span>
		{#if pushHere}
			<Button
				disabled={git.repo.busy}
				title={`Push to ${pushHere.name}`}
				onclick={git.branch.syncNow}
			>
				<Icon icon={ArrowUp} class="size-3.5" />
				{pushHere.ahead}
			</Button>
		{:else if upstream && (upstream.ahead > 0 || upstream.behind > 0)}
			<span class="counts" title={`Ahead of and behind ${upstream.name}`}>
				↑{upstream.ahead} ↓{upstream.behind}
			</span>
		{/if}
		<IconButton
			size="row"
			icon={RefreshCw}
			label="Fetch"
			shortcut={git.keysFor("git.fetch")}
			disabled={git.repo.busy || state.publishRemote === null}
			onclick={git.branch.fetch}
		/>
	</div>
{/if}

<style>
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	min-height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-sm);
}

.branch {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	font-family: var(--font-mono);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.upstream,
.counts {
	color: var(--color-text-muted);
}

.counts {
	flex: none;
	font-size: var(--text-xs);
}
</style>
