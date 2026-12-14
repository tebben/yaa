<script lang="ts">
import { Files, LoaderCircle, Pin, RotateCw, Rows3 } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { count, kindName, leftText } from "../format.ts";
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
	knowledge.facts.filter((fact) => fact.space === space.id),
);
const now = Date.now();
const due = $derived(
	facts.filter((fact) => fact.reviewAt !== null && fact.reviewAt <= now).length,
);
// Each kind's share of the documents, as parts of one bar.
const TONES = ["blue", "purple", "green", "orange", "cyan", "neutral"];
const shares = $derived(
	knowledge.facets.kinds.map((kind, index) => ({
		kind: kind.value,
		share: space.documents === 0 ? 0 : kind.documents / space.documents,
		tone: TONES[index % TONES.length],
	})),
);
// How far this space's batches got.
const queued = $derived.by(() => {
	const mine = knowledge.activity.batches.filter(
		(batch) => batch.space === space.id,
	);
	const total = mine.reduce((sum, batch) => sum + batch.total, 0);
	const left = mine.reduce((sum, batch) => sum + batch.left, 0);
	return total === 0 ? 1 : (total - left) / total;
});
const processingNote = $derived(
	[
		space.processing > 0 ? leftText(knowledge.activity.leftMs) : "",
		space.failed > 0 ? `${space.failed} failed` : "",
	]
		.filter((part) => part !== "")
		.join(" · ") || "nothing failed",
);
const proposed = $derived(
	knowledge.inbox.filter((fact) => fact.space === space.id).length,
);
</script>

<div class="stats">
	<div class="stat">
		<span class="label"><Files size={13} /> Documents</span>
		<span class="number">{space.documents.toLocaleString("en")}</span>
		{#if shares.length > 1}
			<span class="bar">
				{#each shares as part (part.kind)}
					<span
						class="part"
						title={kindName(part.kind)}
						style:flex-grow={part.share}
						style:background={`var(--color-tone-${part.tone})`}
					></span>
				{/each}
			</span>
		{/if}
		<span class="note">{kinds || "none yet"}</span>
	</div>
	<div class="stat">
		<span class="label"><Rows3 size={13} /> Passages</span>
		<span class="number">{space.passages.toLocaleString("en")}</span>
		<span class="note">what search reads</span>
	</div>
	<div class="stat">
		<span class="label"><Pin size={13} /> Facts</span>
		<span class="number">{facts.length.toLocaleString("en")}</span>
		<span class="note"
			>{due > 0
				? `${due} due for review`
				: proposed > 0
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
		<span class="bar" style:--done={queued}><span class="done"></span></span>
		<span class="note" class:failed={space.failed > 0}>{processingNote}</span>
	</button>
</div>

<style>
.bar {
	display: flex;
	gap: var(--spacing-0_5);
	height: var(--spacing-1);
	margin: var(--spacing-1) 0;
	overflow: hidden;
	border-radius: var(--radius-chip);
	background: var(--color-border-strong);
}
.part {
	flex-basis: 0;
}
.done {
	width: calc(var(--done) * 100%);
	background: var(--color-state-running);
}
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
	font-size: var(--text-sm);
}
.number {
	font-size: var(--text-heading);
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
