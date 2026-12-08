<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import Check from "@lucide/svelte/icons/check";
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Button, Icon } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The foot's one main button: commit, or what there is to push or pull. Its
// icon turns while that runs.
let { git, commits }: { git: GitPanelController; commits: boolean } = $props();
const icons = {
	publish: CloudUpload,
	push: ArrowUp,
	forcePush: ArrowUp,
	pull: ArrowDown,
	pullAndPush: RefreshCw,
} as const;
const step = $derived(commits ? undefined : git.branch.step);
const syncing = $derived(
	git.repo.task !== null && git.repo.task.kind !== "fetch",
);
</script>

{#if step}
	<Button
		variant="primary"
		disabled={git.repo.busy}
		title={git.keysFor("git.sync").join(", ")}
		onclick={() => git.branch.sync(step)}
	>
		<Icon
			icon={syncing ? LoaderCircle : icons[step.kind]}
			spin={syncing}
			class="size-3.5"
		/>
		<span class="label">{step.label}</span>
	</Button>
{:else}
	<Button variant="primary" disabled={!git.canCommit} onclick={git.commit}>
		<Icon
			icon={git.committing ? LoaderCircle : Check}
			spin={git.committing}
			class="size-3.5"
		/>
		Commit
	</Button>
{/if}

<style>
.label {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
