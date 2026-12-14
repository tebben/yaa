<script lang="ts">
import { LoaderCircle } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { leftShort } from "../table.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// How far processing of the space's documents is, and a link to those that
// failed, which filters the table to them.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const batches = $derived(
	knowledge.activity.batches.filter((batch) => batch.space === space.id),
);
const total = $derived(batches.reduce((sum, batch) => sum + batch.total, 0));
const left = $derived(batches.reduce((sum, batch) => sum + batch.left, 0));
</script>

{#if space.processing > 0 || space.failed > 0}
	<div class="strip">
		{#if space.processing > 0 && total > 0}
			<span class="spin"><LoaderCircle size={12} class="yaa-spin" /></span>
			<span>Processing {total - left} of {total}</span>
			<span class="bar" aria-hidden="true"
				><i style:width={`${((total - left) / total) * 100}%`}></i></span
			>
			<span class="muted">{leftShort(knowledge.activity.leftMs)}</span>
		{:else if space.processing > 0}
			<span class="spin"><LoaderCircle size={12} class="yaa-spin" /></span>
			<span>Processing {space.processing}</span>
		{/if}
		<span class="grow"></span>
		{#if space.failed > 0}
			<button
				type="button"
				class="failed"
				onclick={() => knowledge.library.filters.only("failed")}
			>
				{space.failed} failed
			</button>
		{/if}
	</div>
{/if}

<style>
.strip {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	height: calc(var(--spacing-row) + var(--spacing-1_5));
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.spin {
	display: flex;
	color: var(--color-state-running);
}
.bar {
	display: flex;
	width: calc(var(--spacing-graph) * 2);
	height: var(--spacing-1);
	overflow: hidden;
	border-radius: var(--radius-chip);
	background: var(--color-border-strong);
}
.bar i {
	background: var(--color-state-running);
}
.muted {
	color: var(--color-text-muted);
}
.grow {
	flex: 1;
}
.failed {
	color: var(--color-state-error);
	text-decoration: underline;
}
</style>
