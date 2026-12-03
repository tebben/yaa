<script lang="ts">
import ScanSearch from "@lucide/svelte/icons/scan-search";
import { verdictTitle } from "@yaa/contracts/review-report";
import { Button, Icon } from "@yaa/ui";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// Before the request is made: a review of the branch, or what it found
// (docs/spec/14-review.md).
let { pr }: { pr: PullRequestPanel } = $props();
const reviewed = $derived(pr.reviewed);
</script>

<div class="review">
	<Icon icon={ScanSearch} class="size-3.5" />
	{#if reviewed === null}
		<span class="what"
			>An agent can check the branch before anyone sees it.</span
		>
		<Button onclick={pr.reviewBranch}>Review first</Button>
	{:else}
		<span class="what">
			{#if reviewed.must > 0}
				The review has
				{reviewed.must === 1
					? "1 open Must finding"
					: `${reviewed.must} open Must findings`}.
			{:else if reviewed.verdict}
				Review: {verdictTitle[reviewed.verdict]}.
			{:else}
				The review is under way.
			{/if}
		</span>
		<Button onclick={pr.showReview}>Show</Button>
	{/if}
</div>

<style>
.review {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.what {
	flex: 1;
	min-width: 0;
}
.review :global(button) {
	width: auto;
}
</style>
