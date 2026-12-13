<script lang="ts">
import { Check, X } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { IconButton } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";

// New tags a summary model suggested for a space's documents, each with how
// many it suggested it for: accepting adds it to the vocabulary and those
// documents, dismissing keeps it from being suggested again.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

{#if knowledge.suggestions.length > 0}
	<div class="row">
		<span class="text">
			<span class="name">Suggested tags</span>
			<span class="note"
				>Tags the summary model would add. Accept one to add it to the list
				above.</span
			>
		</span>
	</div>
	<ul class="tags">
		{#each knowledge.suggestions as { value, documents } (value)}
			<li class="tag">
				<span class="label">#{value}</span>
				<span class="n">{documents}</span>
				<IconButton
					icon={Check}
					label={`Add ${value} to the tags of ${space.name}`}
					onclick={() => void knowledge.acceptSuggestion(space.id, value)}
				/>
				<IconButton
					icon={X}
					label={`Never suggest ${value} again`}
					onclick={() => void knowledge.dismissSuggestion(space.id, value)}
				/>
			</li>
		{/each}
	</ul>
{/if}

<style>
.row {
	display: flex;
	padding: var(--spacing-2_5) var(--spacing-3_5) var(--spacing-1);
}
.text {
	display: flex;
	flex-direction: column;
}
.name {
	color: var(--color-text);
}
.note {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.tags {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
	margin: 0;
	padding: var(--spacing-1) var(--spacing-3_5) var(--spacing-2_5);
	list-style: none;
}
.tag {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	padding-left: var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	font-size: var(--text-sm);
}
.n {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
</style>
