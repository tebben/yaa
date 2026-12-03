<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import GitBranch from "@lucide/svelte/icons/git-branch";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Button, Icon, IconButton } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The branch, where it stands against its upstream, and fetching.
let { git }: { git: GitPanelController } = $props();
const state = $derived(git.repo.state);
const upstream = $derived(state?.upstream);
// When the upstream shares the branch's name, show just the remote so a long
// branch name never pushes the upstream out of sight.
const upstreamLabel = $derived.by(() => {
	if (!upstream) return undefined;
	const suffix = state?.branch ? `/${state.branch}` : undefined;
	if (suffix !== undefined && upstream.name.endsWith(suffix)) {
		return upstream.name.slice(0, -suffix.length);
	}
	return upstream.name;
});
// With changes to commit the foot's button commits, so syncing is here.
const syncHere = $derived(git.hasChanges ? git.branch.step : undefined);
</script>

{#if state}
	<div class="bar">
		<Icon icon={GitBranch} class="size-3.5 shrink-0" />
		<span
			class="branch"
			title={upstream ? `Tracks ${upstream.name}` : "Not published"}
		>
			<span class="name">{state.branch ?? "detached"}</span>
			{#if upstreamLabel}
				<span class="upstream">→ {upstreamLabel}</span>
			{/if}
		</span>
		{#if syncHere}
			<Button
				disabled={git.repo.busy}
				title={syncHere.label}
				onclick={git.branch.syncNow}
			>
				{#if upstream}
					<Icon icon={ArrowUp} class="size-3.5" />
					{upstream.ahead}
					{#if upstream.behind > 0}
						<Icon icon={ArrowDown} class="size-3.5" />
						{upstream.behind}
					{/if}
				{:else}
					<Icon icon={CloudUpload} class="size-3.5" />
					Publish
				{/if}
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
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	font-family: var(--font-mono);
	white-space: nowrap;
}

.name {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
}

.upstream {
	flex: none;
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
