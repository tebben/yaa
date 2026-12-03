<script lang="ts">
import FolderTree from "@lucide/svelte/icons/folder-tree";
import Layers from "@lucide/svelte/icons/layers";
import ListFilter from "@lucide/svelte/icons/list-filter";
import type { FindingAxis } from "@yaa/contracts/annotations";
import { AXES, axisTitle } from "@yaa/contracts/review-report";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { Button, IconButton, Markdown, Menu } from "@yaa/ui";
import { untrack } from "svelte";
import FindingRow from "./FindingRow.svelte";
import PublishForm from "./PublishForm.svelte";
import ReviewFoot from "./ReviewFoot.svelte";
import ReviewHead from "./ReviewHead.svelte";
import { filterLabel, type ListAuthor, type ListState } from "./review-list.ts";
import { createReviewPanel } from "./review-panel.svelte.ts";
import StartCard from "./StartCard.svelte";

let { panel }: PanelProps = $props();
const review = createReviewPanel(untrack(() => panel));

const STATES: readonly [ListState, string][] = [
	["open", "Open"],
	["dismissed", "Dismissed"],
	["resolved", "Resolved"],
	["published", "Published"],
];
const AUTHORS: readonly [ListAuthor, string][] = [
	["you", "You"],
	["agent", "The agent"],
	["reviewer", "Reviewers"],
];
const filterItems = $derived([
	...STATES.map(([state, label]) => ({
		value: `state:${state}`,
		label: `${review.filter.states.has(state) ? "✓ " : ""}${label}`,
		detail: String(review.countState(state)),
	})),
	...AXES.map((axis: FindingAxis) => ({
		value: `axis:${axis}`,
		label: `${review.filter.axes.has(axis) ? "✓ " : ""}${axisTitle[axis]}`,
		detail: String(review.countAxis(axis)),
	})),
	...AUTHORS.map(([author, label]) => ({
		value: `author:${author}`,
		label: `${review.filter.authors.has(author) ? "✓ " : ""}${label}`,
		detail: String(review.countAuthor(author)),
	})),
]);
const toggle = (value: string) => {
	const state = STATES.find(([one]) => `state:${one}` === value);
	const axis = AXES.find((one) => `axis:${one}` === value);
	const author = AUTHORS.find(([one]) => `author:${one}` === value);
	if (state) review.toggleState(state[0]);
	else if (axis) review.toggleAxis(axis);
	else if (author) review.toggleAuthor(author[0]);
};
</script>

<section class="review" aria-label="Review">
	{#if review.start}
		<StartCard panel={review} />
	{:else}
		<ReviewHead panel={review} />
		{#if review.showingReport && review.report}
			<div class="report">
				<div class="report-bar">
					<Button variant="ghost" onclick={review.copyReport}>Copy</Button>
					<Button variant="ghost" onclick={review.toggleReport}>Close</Button>
				</div>
				<Markdown text={review.report} />
			</div>
		{:else}
			<div class="bar">
				<Menu
					icon={ListFilter}
					text={filterLabel(review.filter)}
					label="Filter"
					items={filterItems}
					value=""
					open={review.filterOpen}
					onopenchange={(open) => (review.filterOpen = open)}
					onselect={toggle}
					side="bottom"
				/>
				<IconButton
					size="row"
					icon={review.grouping === "axis" ? Layers : FolderTree}
					label={review.grouping === "axis" ? "Group by file" : "Group by axis"}
					shortcut={review.keysFor("review.group")}
					onclick={review.toggleGrouping}
				/>
			</div>
			<div class="list" {@attach review.attachList}>
				{#each review.groups as group (group.key)}
					<section aria-label={group.title}>
						<h3>{group.title} <span>{group.items.length}</span></h3>
						<ul>
							{#each group.items as annotation (annotation.id)}
								<li>
									<FindingRow
										panel={review}
										{annotation}
										file={review.grouping === "file"}
									/>
								</li>
							{/each}
						</ul>
					</section>
				{/each}
				{#if review.loaded && review.groups.length === 0}
					<p class="note">
						{review.count === 0
							? review.review
								? review.review.summary
									? "No findings."
									: "No findings yet."
								: "No annotations. Start a review, or select lines in the editor and annotate them."
							: "Nothing matches the filter."}
					</p>
				{/if}
			</div>
		{/if}
	{/if}
	{#if review.message}
		<button
			type="button"
			class="note"
			class:problem={review.message.problem}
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
	padding: var(--spacing-2) var(--spacing-3) 0;
}

.list {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-3);
	min-height: 0;
	overflow: auto;
	padding: var(--spacing-2) var(--spacing-3) var(--spacing-3);
}

h3 {
	display: flex;
	justify-content: space-between;
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
}

.report {
	flex: 1;
	min-height: 0;
	overflow: auto;
	padding: var(--spacing-3);
	font-size: var(--text-sm);
}

.report-bar {
	display: flex;
	justify-content: flex-end;
	gap: var(--spacing-1);
}

.note {
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-align: left;
}

.problem {
	color: var(--color-state-error);
}
</style>
