<script lang="ts">
import { Pin, Target } from "@lucide/svelte";
import type { Fact } from "@yaa/contracts/kb";
import { appliesText, plainMarked, shortDate } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A fact in its space's list: its title and first line, what it applies to
// and when to review it. A press opens it beside the list.
let {
	knowledge,
	fact,
	shown,
}: { knowledge: Knowledge; fact: Fact; shown: boolean } = $props();
</script>

<button
	type="button"
	class={["yaa-row fact", { "yaa-row-selected": shown }]}
	aria-pressed={shown}
	onclick={() => knowledge.showFact(fact.id)}
>
	<span class="pin"><Pin size={14} /></span>
	<span class="text">
		<span class="title">{fact.title}</span>
		<span class="body">{plainMarked({ text: fact.body, marks: [] }).text}</span>
		<span class="meta">
			<Target size={12} />
			{appliesText(fact.appliesTo, knowledge.projectName)}
			{#if fact.reviewAt !== null}
				· review {shortDate(fact.reviewAt, Date.now())}
			{/if}
			{#if fact.author !== "user"}
				· by {fact.author}
			{/if}
		</span>
	</span>
</button>

<style>
.fact {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2_5);
	width: 100%;
	padding: var(--spacing-2_5) var(--spacing-3_5);
	text-align: left;
}
.pin {
	display: flex;
	flex: none;
	margin-top: var(--spacing-0_5);
	color: var(--color-text-muted);
}
.text {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	min-width: 0;
}
.title {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
.body {
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.meta {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
