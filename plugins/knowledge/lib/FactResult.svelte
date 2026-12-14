<script lang="ts">
import { Pin, Target, User } from "@lucide/svelte";
import type { FactHit } from "@yaa/contracts/kb";
import { appliesText, plainMarked, shortDate } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import MarkedText from "./MarkedText.svelte";
import MetaItem from "./MetaItem.svelte";
import ResultCard from "./ResultCard.svelte";
import { spaceIcon } from "./space-icon.ts";

// A fact found: an agent reads it before passages, so it shows first.
let {
	hit,
	knowledge,
	index,
}: { hit: FactHit; knowledge: Knowledge; index: number } = $props();

const space = $derived(knowledge.spaces.find((s) => s.id === hit.fact.space));
const open = () => {
	knowledge.go({ kind: "facts" });
	knowledge.edit(hit.fact.id);
};
</script>

<ResultCard
	title={hit.title.text}
	date={hit.fact.reviewAt === null
		? ""
		: `review ${shortDate(hit.fact.reviewAt, Date.now())}`}
	selected={knowledge.selected === index}
	onselect={() => knowledge.select(index)}
	onopen={open}
>
	{#snippet icon()}
		<Pin size={14} />
	{/snippet}
	{#snippet meta()}
		<MetaItem
			icon={spaceIcon(space ?? { kind: "user", icon: null })}
			text={space?.name ?? hit.fact.space}
			first
		/>
		<MetaItem
			icon={Target}
			text={appliesText(hit.fact.appliesTo, knowledge.projectName)}
		/>
		{#if hit.fact.author !== "user"}
			<MetaItem icon={User} text={hit.fact.author} />
		{/if}
	{/snippet}
	<MarkedText marked={plainMarked(hit.body)} />
</ResultCard>
