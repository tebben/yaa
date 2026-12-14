<script lang="ts">
import { Bookmark, FileStack, ListOrdered } from "@lucide/svelte";
import type { Passage } from "@yaa/contracts/kb";
import { pageLabel, scoreText, shortDate } from "../format.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import MarkedText from "./MarkedText.svelte";
import MetaItem from "./MetaItem.svelte";
import ResultCard from "./ResultCard.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import { spaceIcon } from "./space-icon.ts";

// A passage found: its document, where in it, and the text with its matches;
// selected, with the text around it too. Its menu is its document's.
let {
	passage,
	knowledge,
	keys,
	index,
}: {
	passage: Passage;
	knowledge: Knowledge;
	keys: SectionKeys;
	index: number;
} = $props();

const space = $derived(
	knowledge.spaces.find((s) => s.id === passage.document.space),
);
const page = $derived(pageLabel(passage.pageFrom, passage.pageTo));
const Kind = $derived(kindIcon(passage.document.kind));
</script>

<ResultCard
	title={passage.document.title}
	date={shortDate(passage.document.date, Date.now())}
	selected={knowledge.selected === index}
	onselect={() => knowledge.select(index)}
	onopen={() => knowledge.openDocument(passage.document.id)}
	menu={keys.documentMenu(passage.document)}
>
	{#snippet icon()}
		<Kind size={14} />
	{/snippet}
	{#snippet meta()}
		<MetaItem
			icon={spaceIcon(space ?? { kind: "user", icon: null })}
			text={space?.name ?? passage.document.space}
			first
		/>
		{#if page !== ""}
			<MetaItem icon={FileStack} text={page} />
		{/if}
		{#if passage.headingPath.length > 0}
			<MetaItem icon={Bookmark} text={passage.headingPath.join(" › ")} />
		{/if}
		{#if knowledge.showRanks}
			<MetaItem icon={ListOrdered} text={scoreText(passage)} />
		{/if}
	{/snippet}
	{#if knowledge.selected === index && passage.before !== null}
		<span class="around">{passage.before} </span>
	{/if}
	<MarkedText marked={passage.snippet} />
	{#if knowledge.selected === index && passage.after !== null}
		<span class="around"> {passage.after}</span>
	{/if}
</ResultCard>

<style>
.around {
	color: var(--color-text-muted);
}
</style>
