<script lang="ts">
import ListFilter from "@lucide/svelte/icons/list-filter";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { Menu, Segmented } from "@yaa/ui";
import { untrack } from "svelte";
import FileList from "./FileList.svelte";
import FindingList from "./FindingList.svelte";
import PublishForm from "./PublishForm.svelte";
import ReviewFoot from "./ReviewFoot.svelte";
import ReviewHead from "./ReviewHead.svelte";
import { createReviewPanel } from "./review-panel.svelte.ts";
import StartCard from "./StartCard.svelte";

// The review: what it is of, the list as findings or as files to read, and
// at the foot what it needs next (docs/spec/14-review.md).
let { panel }: PanelProps = $props();
const review = createReviewPanel(untrack(() => panel));
</script>

<section class="review" aria-label="Review">
	{#if review.start}
		<StartCard panel={review} />
	{:else}
		<ReviewHead panel={review} />
		{#if review.count > 0 || review.review}
			<div class="bar">
				<Segmented
					label="List"
					value={review.mode}
					options={[
						{ value: "findings", label: "Findings" },
						{ value: "files", label: "By file" },
					]}
					onchange={(mode) =>
						review.setMode(mode === "files" ? "files" : "findings")}
				/>
				<Menu
					icon={ListFilter}
					text={review.filtered ? "Filtered" : undefined}
					label="Filter"
					items={review.filterItems}
					value=""
					open={review.filterOpen}
					onopenchange={(open) => (review.filterOpen = open)}
					onselect={review.chooseFilter}
					side="bottom"
					align="end"
				/>
			</div>
		{/if}
		<div class="list" {@attach review.attachList}>
			{#if !review.loaded}
				<!-- Nothing until core has answered. -->
			{:else if review.count === 0}
				<p class="note">
					{review.review?.summary
						? "No findings."
						: review.review
							? "No findings yet. They come in here as the agent writes them."
							: "No annotations."}
				</p>
			{:else if review.mode === "files"}
				<FileList panel={review} />
			{:else}
				<FindingList panel={review} />
			{/if}
		</div>
	{/if}
	{#if review.message}
		<button
			type="button"
			class="note message"
			class:problem={review.message.problem}
			title="Dismiss"
			onclick={review.dismissMessage}
		>
			{review.message.text}
		</button>
	{/if}
	{#if review.publishing}
		<PublishForm panel={review} />
	{:else if !review.start}
		<ReviewFoot panel={review} />
	{/if}
</section>

<style>
.review {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

.bar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	padding: var(--spacing-3) var(--spacing-3) var(--spacing-1);
}

.list {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: auto;
	padding: var(--spacing-2) var(--spacing-2) var(--spacing-4);
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-align: left;
}

.message {
	border-top: 1px solid var(--color-border);
}

.problem {
	color: var(--color-state-error);
}
</style>
