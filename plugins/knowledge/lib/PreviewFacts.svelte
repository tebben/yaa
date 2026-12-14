<script lang="ts">
import { History, Link, Sparkles, User } from "@lucide/svelte";
import type { KbDocument, TagOrigin } from "@yaa/contracts/kb";
import { languageName, tagOriginName } from "../format.ts";

// What a previewed document is, as label and value: its summary, its tags
// with where each came from, its language and what its source told.
let { document }: { document: KbDocument } = $props();

const ORIGIN_ICONS = {
	source: Link,
	user: User,
	model: Sparkles,
	earlier: History,
} satisfies Record<TagOrigin, typeof Link>;
// The state and author already show under the title.
const SHOWN_ABOVE = new Set(["State", "Author"]);
const details = $derived(
	document.details.filter(([label]) => !SHOWN_ABOVE.has(label)),
);
</script>

<dl class="facts">
	{#if document.summary !== null}
		<dt>Summary</dt>
		<dd>{document.summary}</dd>
	{/if}
	{#if document.tags.length > 0}
		<dt>Tags</dt>
		<dd class="tags">
			{#each document.tags as tag (tag.name)}
				{@const Icon = ORIGIN_ICONS[tag.origin]}
				<span class="tag" title={tagOriginName(tag.origin)}
					><Icon size={11} /> {tag.name}</span
				>
			{/each}
		</dd>
	{/if}
	{#if document.language !== null}
		<dt>Language</dt>
		<dd>{languageName(document.language)}</dd>
	{/if}
	{#each details as [label, value] (label)}
		<dt>{label}</dt>
		<dd class="value">{value}</dd>
	{/each}
</dl>

<style>
.facts {
	display: grid;
	grid-template-columns: max-content minmax(0, 1fr);
	gap: var(--spacing-2) var(--spacing-4);
	margin: 0;
	padding-bottom: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-sm);
}
dt {
	color: var(--color-text-muted);
}
dd {
	margin: 0;
	color: var(--color-text);
}
.tags {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1);
}
.tag {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.value {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
</style>
