<script lang="ts">
import FileText from "@lucide/svelte/icons/file-text";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import MessageSquare from "@lucide/svelte/icons/message-square";
import X from "@lucide/svelte/icons/x";
import { referenceTitle, verdictTitle } from "@yaa/contracts/review-report";
import { Icon, IconButton } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// What the review is of and against, whose change it is, the base, and
// compact status/count badges (the full summary lives in the editor report).
let { panel }: { panel: ReviewPanelController } = $props();
const review = $derived(panel.review);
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
				icon={FileText}
				label="Open review report"
				onclick={panel.openReport}
			/>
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
		</div>
		<div class="line badges">
			{#if review.summary}
				<span class={["pill", review.summary.verdict]}>
					{verdictTitle[review.summary.verdict]}
				</span>
			{:else}
				<span class="pill running">Reviewing…</span>
			{/if}
			{#if panel.mustCount > 0}
				<span class="pill must">{panel.mustCount} must</span>
			{/if}
			{#if panel.couldCount > 0}
				<span class="pill">{panel.couldCount} could</span>
			{/if}
			{#if panel.resolvedCount > 0}
				<span class="pill resolved">{panel.resolvedCount} resolved</span>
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
				<span class="pill running">{review.waiting} queued</span>
			{/if}
		</div>
		{#each review.actions as action (action.id)}
			<div class="line facts">
				<span>Queued: {action.label}</span>
				<IconButton
					icon={X}
					size="row"
					label={`Cancel ${action.label}`}
					onclick={() => panel.cancelQueued(action.id)}
				/>
			</div>
		{/each}
		<p class="reference">
			{#if review.references.length > 0}
				Against {review.references.map(referenceTitle).join(", ")}
			{:else if review.summary?.found}
				Spec: {review.summary.found}, found by the agent
			{:else}
				No spec: reviewed on Standards and Correctness
			{/if}
		</p>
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

.badges {
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
	margin-top: var(--spacing-0_5);
	font-size: var(--text-xs);
}

.pill {
	padding: var(--spacing-0_5) var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
}

.pill.needsChanges,
.pill.must {
	color: var(--color-state-error);
}

.pill.looksGood,
.pill.resolved {
	color: var(--color-state-done);
}

.pill.needsDiscussion {
	color: var(--color-state-attention);
}

.pill.running {
	color: var(--color-state-running);
}

.reference {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
