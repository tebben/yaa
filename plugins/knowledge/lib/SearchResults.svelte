<script lang="ts">
import { Pin, Search } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import FilterChip from "./FilterChip.svelte";
import type { Hit } from "./hits.ts";
import { passageGroups } from "./hits.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import MarkedText from "./MarkedText.svelte";
import ResultDocument from "./ResultDocument.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// What a search found, in place of the table: the facts first, then the
// passages grouped by document, each with its page; then a way to search
// every space. Picking a passage shows its document at the page.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space | undefined } =
	$props();

const library = $derived(knowledge.library);
const result = $derived(library.result);
const hits = $derived(library.hits);
const groups = $derived(passageGroups(hits));
const facts = $derived(
	hits.flatMap((hit, index) => (hit.kind === "fact" ? [{ hit, index }] : [])),
);
const filters = $derived(library.filters);
const summary = $derived(
	result === undefined
		? "Searching…"
		: [
				result.facts.length > 0
					? `${result.facts.length} ${result.facts.length === 1 ? "fact" : "facts"}`
					: "",
				`${result.passages.length} ${result.passages.length === 1 ? "passage" : "passages"}`,
			]
				.filter((part) => part !== "")
				.join(" · "),
);
const select = (index: number, hit: Hit) => {
	library.pick(index);
	keys.showHit(hit);
};
</script>

<div class="top">
	<span class="summary">{summary}</span>
	<FilterChip
		label="Kind"
		items={knowledge.facets.kinds.map(({ value, documents }) => ({
			value,
			label: value,
			detail: String(documents),
		}))}
		picked={filters.selection.kinds}
		ontoggle={(value) => {
			const kind = knowledge.facets.kinds.find((one) => one.value === value);
			if (kind !== undefined) filters.toggleKind(kind.value);
		}}
	/>
	<FilterChip
		label="Tag"
		items={knowledge.facets.tags.map(({ value, documents }) => ({
			value,
			label: value,
			detail: String(documents),
		}))}
		picked={filters.selection.tags}
		ontoggle={(value) => filters.toggleTag(value)}
	/>
</div>
<div class="list">
	{#if facts.length > 0}
		<div class="group">Fact</div>
		{#each facts as { hit, index } (index)}
			{#if hit.kind === "fact"}
				<button
					type="button"
					class={[
						"yaa-row fact",
						{ "yaa-row-selected": library.hit === index },
					]}
					onclick={() => select(index, hit)}
				>
					<Pin size={14} />
					<span><MarkedText marked={hit.fact.title} /></span>
				</button>
			{/if}
		{/each}
	{/if}
	{#if groups.length > 0}
		<div class="group">Passages</div>
		{#each groups as group (group.document.id)}
			<ResultDocument {group} selected={library.hit} onpick={select} />
		{/each}
	{/if}
	{#if space !== undefined}
		<button
			type="button"
			class="all"
			onclick={() => {
				const query = library.query;
				knowledge.go({ kind: "search", query, shown: null });
			}}
		>
			<Search size={14} />Search all spaces
		</button>
	{/if}
</div>

<style>
.top {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2_5) 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.summary {
	flex: 1;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.list {
	flex: 1;
	min-height: 0;
	padding-bottom: var(--spacing-3);
	overflow: hidden auto;
}
.group {
	padding: var(--spacing-3) var(--spacing-3_5) var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.fact {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-3_5);
	color: var(--color-text);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
	text-align: left;
}
.fact :global(svg) {
	color: var(--color-accent);
}
.all {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin: var(--spacing-3) var(--spacing-3_5) 0;
	color: var(--color-accent);
	font-size: var(--text-sm);
}
</style>
