<script lang="ts">
import Info from "@lucide/svelte/icons/info";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Button, Icon } from "@yaa/ui";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// What the request lacks of the branch, on one line, with the step that
// comes first: committing, in the git panel's message box, which it brings
// into view, or the push or pull the git panel offers. The request's own
// step keeps the main button.
let { pr }: { pr: PullRequestPanel } = $props();
const lead = $derived(pr.lead);
const verbs = {
	publish: "Publish",
	push: "Push",
	forcePush: "Force push",
	pull: "Pull",
	pullAndPush: "Pull and push",
} as const;
</script>

{#if lead && pr.lacking}
	<p class="line">
		<Icon icon={Info} class="size-3.5 shrink-0" />
		<span class="what" title={pr.lacking}>{pr.lacking}</span>
		<Button
			variant="ghost"
			disabled={pr.busy}
			title={lead.sync === undefined
				? "Opens the Git panel's message box"
				: lead.sync.label}
			onclick={pr.runLead}
		>
			{#if pr.busy && lead.sync}
				<Icon icon={LoaderCircle} spin class="size-3.5" />
			{/if}
			{lead.sync === undefined ? "Commit" : verbs[lead.sync.kind]}
		</Button>
	</p>
{/if}

<style>
.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.what {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.line :global(button) {
	flex: none;
	width: auto;
}
</style>
