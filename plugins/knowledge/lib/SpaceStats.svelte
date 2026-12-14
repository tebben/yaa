<script lang="ts">
import { Files, LoaderCircle, Pin, RotateCw, Rows3 } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { count, kindName } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A space's numbers: documents by kind, passages, facts with the proposals
// waiting in the Inbox, and what is left to process, which opens Activity.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const kinds = $derived(
	knowledge.facets.kinds
		.map((kind) => `${kind.documents} ${kindName(kind.value)}`)
		.join(" · "),
);
const facts = $derived(
	knowledge.facts.filter((fact) => fact.space === space.id).length,
);
const proposed = $derived(
	knowledge.inbox.filter((fact) => fact.space === space.id).length,
);
</script>

<div class="stats">
	<div class="stat">
		<span class="label"><Files size={13} /> Documents</span>
		<span class="number">{space.documents.toLocaleString("en")}</span>
		<span class="note">{kinds || "none yet"}</span>
	</div>
	<div class="stat">
		<span class="label"><Rows3 size={13} /> Passages</span>
		<span class="number">{space.passages.toLocaleString("en")}</span>
		<span class="note">what search reads</span>
	</div>
	<div class="stat">
		<span class="label"><Pin size={13} /> Facts</span>
		<span class="number">{facts.toLocaleString("en")}</span>
		<span class="note"
			>{proposed > 0
				? `${count(proposed, "proposal", "proposals")} in the Inbox`
				: "rules agents follow"}</span
		>
	</div>
	<button
		type="button"
		class="stat"
		onclick={() => knowledge.go({ kind: "activity" })}
	>
		<span class="label"
			>{#if space.processing > 0}
				<LoaderCircle size={13} />
			{:else}
				<RotateCw size={13} />
			{/if}
			Processing</span
		>
		<span class="number"
			>{space.processing.toLocaleString("en")}
			<small>left</small></span
		>
		<span class="note" class:failed={space.failed > 0}
			>{space.failed > 0 ? `${space.failed} failed` : "nothing failed"}</span
		>
	</button>
</div>

<style>
.stats {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: var(--spacing-2);
}
.stat {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	text-align: left;
}
button.stat:hover {
	background: var(--color-hover);
}
.label {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.number {
	font-size: var(--text-title);
	font-variant-numeric: tabular-nums;
}
.number small {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.failed {
	color: var(--color-state-error);
}
</style>
