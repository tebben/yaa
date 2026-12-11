<script lang="ts">
import ListChecks from "@lucide/svelte/icons/list-checks";
import type { PromptReview } from "@yaa/contracts/agent-events";
import { Icon } from "@yaa/ui";
import { PROMPT_FINDINGS, reviewPromptTitle } from "./review-chat.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// A message the review sent for the user: what it asks for, what the user
// typed for it and the findings it is about, in place of the instructions
// the agent reads, which stay a click away.
let {
	itemKey,
	text,
	review,
	view,
}: {
	itemKey: number;
	text: string;
	review: PromptReview;
	view: TranscriptView;
} = $props();

const expanded = $derived(view.isOpen(itemKey, false));
const shown = $derived(review.ids.slice(0, PROMPT_FINDINGS));
</script>

<div class="prompt">
	<p class="title">
		<Icon icon={ListChecks} class="size-3.5 shrink-0" />
		{reviewPromptTitle(review)}
	</p>
	{#if review.note !== undefined}
		<p class="note">{review.note}</p>
	{/if}
	{#if shown.length > 0}
		<ul>
			{#each shown as id (id)}
				<li>
					<button type="button" data-nav onclick={() => view.openFinding(id)}>
						{view.findingTitle(id) ?? "A finding that is gone"}
					</button>
				</li>
			{/each}
			{#if review.ids.length > shown.length}
				<li class="rest">and {review.ids.length - shown.length} more</li>
			{/if}
		</ul>
	{/if}
	{#if expanded}
		<p class="message">{text}</p>
	{/if}
	<button
		type="button"
		class="more"
		data-nav
		aria-expanded={expanded}
		onclick={() => view.toggle(itemKey, false)}
	>
		{expanded ? "Hide the message" : "Show the message"}
	</button>
</div>

<style>
/* The user's side of the conversation, as a prompt they typed is. */
.prompt {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	width: fit-content;
	max-width: 80%;
	margin-top: var(--spacing-2);
	margin-left: auto;
	padding: var(--spacing-2_5) var(--spacing-4);
	border-radius: var(--radius-bubble);
	border-bottom-right-radius: var(--radius-control);
	background: var(--color-selection);
	line-height: var(--leading-prose);
}

.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	font-weight: var(--font-weight-medium);
}

.note,
.message {
	overflow-wrap: anywhere;
	white-space: pre-wrap;
}

.message {
	padding-top: var(--spacing-1_5);
	border-top: 1px solid var(--color-border-strong);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	font-size: var(--text-sm);
}

li button {
	max-width: 100%;
	overflow: hidden;
	color: var(--color-text-soft);
	text-align: left;
	text-overflow: ellipsis;
	white-space: nowrap;
	outline-color: var(--color-focus);
}

li button:hover {
	color: var(--color-text);
	text-decoration: underline;
}

.rest {
	color: var(--color-text-muted);
}

.more {
	align-self: flex-start;
	color: var(--color-accent);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	outline-color: var(--color-focus);
}

.more:hover {
	text-decoration: underline;
}
</style>
