<script lang="ts">
import FileText from "@lucide/svelte/icons/file-text";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import MessageSquare from "@lucide/svelte/icons/message-square";
import { referenceTitle, verdictTitle } from "@yaa/contracts/review-report";
import { Icon, IconButton } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// What the review is of and whose, the verdict with the start of the
// summary, and what it was checked against. The whole summary is the report.
let { panel }: { panel: ReviewPanelController } = $props();
const review = $derived(panel.review);
const files = $derived(panel.changedFiles);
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
				<span class="title">Review of this branch</span>
			{/if}
			<IconButton
				size="row"
				icon={FileText}
				label="Open the review's report"
				shortcut={panel.keysFor("review.report")}
				onclick={panel.openReport}
			/>
			<IconButton
				size="row"
				icon={MessageSquare}
				label="Show the review's chat"
				onclick={panel.openChat}
			/>
		</div>
		<p
			class="facts"
			title={`${review.base.target} at ${review.base.commit.slice(0, 7)}`}
		>
			{review.own
				? "Your branch"
				: `${review.request?.author ?? "Someone"}'s ${review.request?.term ?? "request"}`}
			· {files} {files === 1 ? "file" : "files"} against {review.base.target}
			· by {review.agent}
		</p>
		<div class="line verdicts">
			{#if review.summary}
				<span class={["pill", review.summary.verdict]}>
					{verdictTitle[review.summary.verdict]}
				</span>
			{:else}
				<span class="pill running">Reviewing…</span>
			{/if}
			{#if review.secondOpinion}
				<span
					class={["pill", review.secondOpinion.summary?.verdict ?? "running"]}
				>
					{review.secondOpinion.agent}:
					{review.secondOpinion.summary
						? verdictTitle[review.secondOpinion.summary.verdict]
						: "reviewing…"}
				</span>
			{/if}
		</div>
		{#if review.summary}
			<button
				type="button"
				class="summary"
				title="Open the review's report"
				onclick={panel.openReport}
			>
				{review.summary.text}
			</button>
		{/if}
		<p class="facts">
			{#if review.references.length > 0}
				Checked against {review.references.map(referenceTitle).join(", ")}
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
	gap: var(--spacing-1_5);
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
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}

.verdicts {
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
	font-size: var(--text-xs);
}

.pill {
	padding: var(--spacing-0_5) var(--spacing-2);
	border: 1px solid var(--color-border);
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

.pill.running {
	color: var(--color-state-running);
}

.summary {
	display: -webkit-box;
	overflow: hidden;
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	line-height: var(--leading-base);
	text-align: left;
	outline-color: var(--color-focus);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}

.summary:hover,
.summary:focus-visible {
	color: var(--color-text);
}

.summary:focus-visible {
	outline-style: solid;
	outline-width: 1px;
}
</style>
