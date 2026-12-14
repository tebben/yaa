<script lang="ts">
import { Bookmark, FileStack, Pin } from "@lucide/svelte";
import { pageLabel, plainMarked, shortDate } from "../format.ts";
import FilterBar from "./FilterBar.svelte";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import MarkedText from "./MarkedText.svelte";
import MetaItem from "./MetaItem.svelte";
import ResultCard from "./ResultCard.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// What a search inside a space found, in place of its tab: the space's
// filter chips, then its facts, then its passages. A press picks one, a
// second opens it.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const result = $derived(knowledge.spaceResult);
let picked = $state<string | undefined>(undefined);
</script>

<div class="results">
	<FilterBar
		facets={knowledge.facets}
		filters={knowledge.spaceFilters}
		sources={knowledge.sources}
	/>
	{#if result === undefined}
		<p class="hint">Searching…</p>
	{:else if result.facts.length + result.passages.length === 0}
		<p class="hint">Nothing here matches “{knowledge.spaceQuery}”.</p>
	{:else}
		{#if result.facts.length > 0}
			<h2 class="heading">
				<Pin size={12} /> Facts <span>{result.facts.length}</span>
			</h2>
		{/if}
		{#each result.facts as hit (hit.fact.id)}
			<ResultCard
				title={hit.fact.title}
				date=""
				selected={picked === `f${hit.fact.id}`}
				onselect={() => {
					picked = `f${hit.fact.id}`;
				}}
				onopen={() => {
					knowledge.go({ kind: "facts" });
					knowledge.edit(hit.fact.id);
				}}
			>
				{#snippet icon()}
					<Pin size={14} />
				{/snippet}
				{#snippet meta()}
					<MetaItem icon={Pin} text="Fact" first />
				{/snippet}
				<MarkedText marked={plainMarked(hit.body)} />
			</ResultCard>
		{/each}
		{#if result.passages.length > 0}
			<h2 class="heading">
				<FileStack size={12} /> Passages <span>{result.passages.length}</span>
			</h2>
		{/if}
		{#each result.passages as passage (passage.chunk)}
			{@const Kind = kindIcon(passage.document.kind)}
			{@const page = pageLabel(passage.pageFrom, passage.pageTo)}
			<ResultCard
				title={passage.document.title}
				date={shortDate(passage.document.date, Date.now())}
				selected={picked === `p${passage.chunk}`}
				onselect={() => {
					picked = `p${passage.chunk}`;
				}}
				onopen={() => knowledge.openDocument(passage.document.id)}
				menu={keys.documentMenu(passage.document)}
			>
				{#snippet icon()}
					<Kind size={14} />
				{/snippet}
				{#snippet meta()}
					{#if page !== ""}
						<MetaItem icon={FileStack} text={page} first />
					{/if}
					{#if passage.headingPath.length > 0}
						<MetaItem
							icon={Bookmark}
							text={passage.headingPath.join(" › ")}
							first={page === ""}
						/>
					{/if}
				{/snippet}
				<MarkedText marked={passage.snippet} />
			</ResultCard>
		{/each}
	{/if}
</div>

<style>
.results {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.heading {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	margin: var(--spacing-2) 0 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.hint {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.hint {
	padding: var(--spacing-3) var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
