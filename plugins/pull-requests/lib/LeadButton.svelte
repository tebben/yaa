<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import Check from "@lucide/svelte/icons/check";
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Button, Icon } from "@yaa/ui";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// The branch's next step when it comes before the request's own: the same
// commit, push or pull the git panel offers. Committing happens in the git
// panel's message box, which it brings into view.
let { pr }: { pr: PullRequestPanel } = $props();
const lead = $derived(pr.lead);
const icons = {
	publish: CloudUpload,
	push: ArrowUp,
	forcePush: ArrowUp,
	pull: ArrowDown,
	pullAndPush: RefreshCw,
} as const;
</script>

{#if lead}
	<span class="lead">
		<Button
			variant="primary"
			disabled={pr.busy}
			title={lead.kind === "commit"
				? "Opens the Git panel's message box"
				: undefined}
			onclick={pr.runLead}
		>
			{#if pr.busy}
				<Icon icon={LoaderCircle} spin class="size-3.5" />
			{:else}
				<Icon
					icon={lead.sync === undefined ? Check : icons[lead.sync.kind]}
					class="size-3.5"
				/>
			{/if}
			<span class="label">{lead.label}</span>
		</Button>
	</span>
{/if}

<style>
.lead {
	display: flex;
	flex: 1;
	min-width: 0;
}
.lead :global(button) {
	flex: 1;
	min-width: 0;
}
.label {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
