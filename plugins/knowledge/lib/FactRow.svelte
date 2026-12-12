<script lang="ts">
import { Pin } from "@lucide/svelte";
import type { Fact } from "@yaa/contracts/kb";
import { appliesText } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A fact in the list: its title and what it applies to; a press opens it.
let { knowledge, fact }: { knowledge: Knowledge; fact: Fact } = $props();

const selected = $derived(knowledge.editing === fact.id);
</script>

<button
	type="button"
	class="yaa-row fact"
	class:selected
	aria-current={selected ? "true" : undefined}
	onclick={() => knowledge.edit(fact.id)}
>
	<span class="pin"><Pin size={14} /></span>
	<span class="text">
		<span class="title">{fact.title}</span>
		<span class="applies"
			>{appliesText(fact.appliesTo, knowledge.projectName)}</span
		>
	</span>
</button>

<style>
.fact {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2_5);
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-4);
	color: var(--color-text-muted);
	text-align: left;
}
.fact.selected {
	background: var(--color-selection);
}
.pin {
	display: flex;
	flex: none;
	margin-top: var(--spacing-0_5);
}
.text {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.title {
	color: var(--color-text);
	font-size: var(--text-sm);
}
.applies {
	overflow: hidden;
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
