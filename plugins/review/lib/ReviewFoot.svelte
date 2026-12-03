<script lang="ts">
import Ellipsis from "@lucide/svelte/icons/ellipsis";
import { Button, Menu } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// One button with what the review needs next, and the rest in a menu.
let { panel }: { panel: ReviewPanelController } = $props();
const review = $derived(panel.review);
const fixLabel = $derived(`Send ${panel.openFindings} to fix`);
const items = $derived(
	review === null
		? []
		: [
				...(review.own
					? review.request
						? [{ value: "publish", label: "Publish comments" }]
						: []
					: [{ value: "fix", label: fixLabel }]),
				...(panel.openReviewerThreads > 0
					? [{ value: "drafts", label: "Draft replies to reviewers" }]
					: []),
				{ value: "rereview", label: "Re-review" },
				{ value: "second", label: "Second opinion" },
				{ value: "report", label: "Open report" },
				{ value: "copy", label: "Copy report" },
				{ value: "rebase", label: "Rebase base" },
				{ value: "start", label: "Start again" },
			],
);
const choose = (value: string) => {
	panel.moreOpen = false;
	if (value === "publish") panel.openPublishing();
	else if (value === "fix") panel.sendAll();
	else if (value === "drafts") panel.draftAllReviewerThreads();
	else if (value === "rereview") panel.rereview();
	else if (value === "second") panel.openSecondOpinion();
	else if (value === "report") panel.openReport();
	else if (value === "copy") panel.copyReport();
	else if (value === "rebase") panel.rebase();
	else if (value === "start") panel.openStart();
};
</script>

<div class="foot">
	{#if review === null}
		<Button variant="primary" disabled={panel.busy} onclick={panel.openStart}>
			Start review
		</Button>
	{:else if review.own}
		<Button
			variant="primary"
			disabled={panel.busy || panel.openFindings === 0}
			onclick={panel.sendAll}
		>
			{fixLabel}
		</Button>
	{:else}
		<Button
			variant="primary"
			disabled={panel.busy}
			onclick={panel.openPublishing}
		>
			Publish review
		</Button>
	{/if}
	{#if review !== null}
		<Menu
			icon={Ellipsis}
			label="More review actions"
			{items}
			value=""
			open={panel.moreOpen}
			onopenchange={(open) => (panel.moreOpen = open)}
			onselect={choose}
			align="end"
		/>
	{/if}
</div>

<style>
.foot {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

.foot > :global(:first-child) {
	flex: 1;
}
</style>
