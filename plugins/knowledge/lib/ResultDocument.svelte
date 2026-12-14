<script lang="ts">
import { lastPart } from "../format.ts";
import type { Hit, PassageGroup } from "./hits.ts";
import { kindIcon } from "./kind-icon.ts";
import MarkedText from "./MarkedText.svelte";

// A document among search results: its name and how many passages matched,
// then each passage with its page.
let {
	group,
	selected,
	onpick,
}: {
	group: PassageGroup;
	selected: number;
	onpick: (index: number, hit: Hit) => void;
} = $props();

const document = $derived(group.document);
const name = $derived(
	document.sourceUri !== null && !/^https?:/.test(document.sourceUri)
		? lastPart(document.sourceUri)
		: document.title,
);
const icon = $derived(kindIcon({ kind: document.kind, fileName: name }));
</script>

<div class="head">
	<span class="icon" style:color={icon.tone}><icon.icon size={14} /></span>
	<span class="name">{name}</span>
	<span class="count">{group.passages.length}</span>
</div>
{#each group.passages as { passage, index } (passage.chunk)}
	<button
		type="button"
		class={[
			"yaa-row hit",
			{ "yaa-row-selected": selected === index, picked: selected === index },
		]}
		onclick={() => onpick(index, { kind: "passage", passage })}
	>
		<span class="page"
			>{passage.pageFrom === null ? "" : `p. ${passage.pageFrom}`}</span
		>
		<span class="text"><MarkedText marked={passage.snippet} /></span>
	</button>
{/each}

<style>
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-3_5) var(--spacing-0_5);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.icon {
	display: flex;
}
.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.count {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: normal;
}
.hit {
	display: grid;
	grid-template-columns: calc(var(--spacing-graph) + 0px) minmax(0, 1fr);
	gap: var(--spacing-2);
	width: calc(100% - var(--spacing-3_5));
	margin-left: var(--spacing-3_5);
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: 18px;
	text-align: left;
}
.hit.picked {
	color: var(--color-text);
}
.hit.picked::after {
	box-shadow: inset 0 0 0 1px var(--color-focus);
}
.page {
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-2xs);
}
.text {
	display: -webkit-box;
	overflow: hidden;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
</style>
