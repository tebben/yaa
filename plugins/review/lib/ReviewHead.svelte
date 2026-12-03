<script lang="ts">
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import MessageSquare from "@lucide/svelte/icons/message-square";
import { referenceTitle, verdictTitle } from "@yaa/contracts/review-report";
import { Icon, IconButton } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// What the review is of and against, whose change it is, the base, the
// verdict and the summary.
let { panel }: { panel: ReviewPanelController } = $props();
const review = $derived(panel.review);
let unfolded = $state(false);
</script>

{#if review}
	<header class="head">
		<div class="line">
			{#if review.request}
				<Icon icon={GitPullRequest} class="size-3.5 shrink-0" />
				<span class="title" title={review.request.title}>
					#{review.request.number} {review.request.title}
				</span>
			{:else}
				<span class="title">This branch</span>
			{/if}
			<IconButton
				size="row"
				icon={MessageSquare}
				label="Show the review's chat"
				onclick={panel.openChat}
			/>
		</div>
		<div class="line facts">
			<span>
				{review.own
					? "Your branch"
					: `${review.request?.author ?? "Someone"}'s ${review.request?.term ?? "request"}`}
			</span>
			<span class="mono">
				{review.base.target}@{review.base.commit.slice(0, 7)} → HEAD
			</span>
			{#if review.summary}
				<span class={["pill", review.summary.verdict]}>
					{verdictTitle[review.summary.verdict]}
				</span>
			{/if}
			{#if review.secondOpinion}
				<span class="pill">
					2nd: {review.secondOpinion.agent}
					{#if review.secondOpinion.summary}
						· {verdictTitle[review.secondOpinion.summary.verdict]}
					{/if}
				</span>
			{/if}
			{#if review.waiting > 0}
				<span class="queued">{review.waiting} queued</span>
			{/if}
		</div>
		<p class="reference">
			{#if review.references.length > 0}
				Against {review.references.map(referenceTitle).join(", ")}
			{:else if review.summary?.found}
				Spec: {review.summary.found}, found by the agent
			{:else}
				No spec: reviewed on Standards and Correctness
			{/if}
		</p>
		{#if review.summary}
			<button
				type="button"
				class={["summary", { unfolded }]}
				aria-expanded={unfolded}
				onclick={() => (unfolded = !unfolded)}
			>
				{review.summary.text}
			</button>
		{/if}
	</header>
{/if}

<style>
.head {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
}

.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.facts {
	flex-wrap: wrap;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.mono {
	font-family: var(--font-mono);
}

.pill {
	padding: 0 var(--spacing-1_5);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
}

.pill.needsChanges {
	color: var(--color-state-error);
}

.pill.looksGood {
	color: var(--color-state-done);
}

.pill.needsDiscussion {
	color: var(--color-state-attention);
}

.queued {
	color: var(--color-state-running);
}

.reference {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.summary {
	display: -webkit-box;
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}

.summary.unfolded {
	display: block;
}
</style>
