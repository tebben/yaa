<script lang="ts">
import { Sparkles } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { count } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingsBlock from "./SettingsBlock.svelte";

// The tags a space's documents have, most common first, each a shortcut to
// those documents; then the new tags the summary model suggested for three
// documents or more, to add to those documents or dismiss. A space has no
// tags of its own (docs/spec/16-knowledge-base.md, Tags).
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const SHOWN = 16;
const show = (tag: string) => {
	knowledge.openSpace(space.id, "documents");
	knowledge.spaceFilters.toggleTag(tag);
};
</script>

<SettingsBlock title="Documents by tag" count={knowledge.facets.tags.length}>
	{#if knowledge.facets.tags.length > 0}
		<div class="tags">
			{#each knowledge.facets.tags.slice(0, SHOWN) as tag (tag.value)}
				<button
					type="button"
					class="tag"
					title={`Show the ${count(tag.documents, "document", "documents")} tagged ${tag.value}`}
					onclick={() => show(tag.value)}
				>
					{tag.value}
					<span class="n">{tag.documents.toLocaleString("en")}</span>
				</button>
			{/each}
		</div>
	{:else}
		<p class="empty">
			No document here has a tag yet. A document gets tags from its source, from
			you, or from the summary model, which reuses the tags other documents here
			have.
		</p>
	{/if}
	{#if knowledge.suggestions.length > 0}
		<div class="suggested">
			<p class="head">
				<Sparkles size={13} />
				Suggested by the model
			</p>
			{#each knowledge.suggestions as { value: tag, documents } (tag)}
				<div class="row">
					<span class="name">{tag}</span>
					<span class="n">for {count(documents, "document", "documents")}</span>
					<Button
						onclick={() => void knowledge.acceptSuggestions(space.id, [tag])}
						>Add to them</Button
					>
					<Button
						variant="ghost"
						onclick={() => void knowledge.dismissSuggestions(space.id, [tag])}
						>Dismiss</Button
					>
				</div>
			{/each}
		</div>
	{/if}
</SettingsBlock>

<style>
.tags {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
}
.tag {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-control);
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.tag:hover {
	border-color: var(--color-focus);
	color: var(--color-text);
}
.n {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.suggested {
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-1_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	font-size: var(--text-sm);
}
.name {
	color: var(--color-text);
}
.row .n {
	flex: 1;
}
</style>
