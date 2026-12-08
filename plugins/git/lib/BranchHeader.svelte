<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import GitBranch from "@lucide/svelte/icons/git-branch";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { Button, Icon, IconButton } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The panel's header in place of its title: the branch, where it stands
// against its upstream, and fetching.
let {
	git,
	header,
}: { git: GitPanelController; header: PanelContext["header"] } = $props();
const state = $derived(git.repo.state);
const upstream = $derived(state?.upstream);
// An upstream of the branch's own name goes without saying.
const otherUpstream = $derived(
	upstream && !upstream.name.endsWith(`/${state?.branch}`)
		? upstream.name
		: undefined,
);
// With changes to commit the foot's button commits, so syncing is here.
const syncHere = $derived(git.hasChanges ? git.branch.step : undefined);
</script>

<!-- The header moves into the panel's, so it needs a parent of its own. Until
     the repository is read, the panel keeps its title. -->
<div>
	{#if state}
		<div
			class={["header", { "has-sync": syncHere !== undefined }]}
			{@attach header}
		>
			<Icon icon={GitBranch} class="size-3.5 shrink-0" />
			<span
				class="compact"
				title={upstream
					? `${state.branch ?? "detached"} · Tracks ${upstream.name}`
					: `${state.branch ?? "detached"} · Not published`}
			>
				Git
			</span>
			<span
				class="branch"
				title={upstream ? `Tracks ${upstream.name}` : "Not published"}
			>
				<span class="name">{state.branch ?? "detached"}</span>
				{#if otherUpstream}
					<span class="muted">→ {otherUpstream}</span>
				{/if}
			</span>
			{#if syncHere}
				<Button
					disabled={git.repo.busy}
					title={syncHere.label}
					onclick={git.branch.syncNow}
				>
					{#if upstream}
						{#if upstream.ahead > 0}
							<Icon icon={ArrowUp} class="size-3.5" />
							<span class="num">{upstream.ahead}</span>
						{/if}
						{#if upstream.behind > 0}
							<Icon icon={ArrowDown} class="size-3.5" />
							<span class="num">{upstream.behind}</span>
						{/if}
					{:else}
						<Icon icon={CloudUpload} class="size-3.5" />
						Publish
					{/if}
				</Button>
			{:else if upstream && (upstream.ahead > 0 || upstream.behind > 0)}
				<span
					class="counts muted"
					title={`Ahead of and behind ${upstream.name}`}
				>
					{upstream.ahead > 0 ? `↑${upstream.ahead}` : ""}
					{upstream.behind > 0 ? `↓${upstream.behind}` : ""}
				</span>
			{/if}
			<!-- Shows with the panel's own buttons, while the header is hovered. -->
			<span class="fetch yaa-tab-actions">
				<IconButton
					size="row"
					icon={RefreshCw}
					label="Fetch"
					shortcut={git.keysFor("git.fetch")}
					tooltipSide="bottom"
					disabled={git.repo.busy || state.publishRemote === null}
					spinning={git.repo.task?.kind === "fetch"}
					onclick={git.branch.fetch}
				/>
			</span>
		</div>
	{/if}
</div>

<style>
.header {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: 100%;
	min-width: 0;
	padding-left: var(--spacing-3);
	overflow: hidden;
	container: branch / inline-size;
}

.compact {
	display: none;
	min-width: 0;
	overflow: hidden;
	color: inherit;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* Enough of the name stays to tell the branch by. */
.branch {
	display: flex;
	gap: var(--spacing-1);
	min-width: 5ch;
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	white-space: nowrap;
}

.name {
	overflow: hidden;
	text-overflow: ellipsis;
}

.muted {
	color: var(--color-text-muted);
}

.counts {
	flex: none;
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}

.num {
	font-variant-numeric: tabular-nums;
}

.fetch {
	display: flex;
	margin-left: auto;
}

/* Narrow headers fall back to a compact label before crushing the branch
   against Publish. */
@container branch (max-width: 280px) {
	.has-sync .branch {
		display: none;
	}
	.has-sync .compact {
		display: block;
	}
}

@container branch (max-width: 190px) {
	.branch {
		display: none;
	}
	.compact {
		display: block;
	}
}

/* In a narrow panel the name and the sync button come first; F fetches. */
@container branch (max-width: 180px) {
	.fetch {
		display: none;
	}
}
</style>
