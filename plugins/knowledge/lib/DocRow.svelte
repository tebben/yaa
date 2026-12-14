<script lang="ts">
import { CircleAlert, LoaderCircle } from "@lucide/svelte";
import type { KbDocument } from "@yaa/contracts/kb";
import { Checkbox } from "@yaa/ui";
import { sourceCell } from "../format.ts";
import { age, documentName, kindColumn } from "../table.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A document's row: its icon and name, where it came from and how long ago
// it was added, or how far its processing is. A click shows it beside the
// table.
let {
	knowledge,
	keys,
	document,
	layout,
	ticking,
	shown,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	document: KbDocument;
	layout: "wide" | "normal" | "narrow";
	ticking: boolean;
	shown: boolean;
} = $props();

const library = $derived(knowledge.library);
const icon = $derived(kindIcon(document));
const job = $derived(
	knowledge.activity.jobs.find((one) => one.document === document.id),
);
const source = $derived(
	document.source === null ? undefined : knowledge.sourceOf(document.source),
);
const ticked = $derived(library.selection.has(document.id));
</script>

<div
	class={[
		"yaa-row row",
		{
			"yaa-row-selected": shown || ticked,
			focus: library.focused === document.id,
		},
	]}
	{@attach keys.documentMenu(document)}
>
	{#if ticking}
		<Checkbox
			checked={ticked}
			label={`Select ${documentName(document)}`}
			onchange={() => library.selection.toggle(document.id)}
		/>
	{/if}
	<button
		type="button"
		class={["pick", { ticking }]}
		tabindex="-1"
		aria-pressed={shown}
		onclick={() => knowledge.showRow(document.id)}
	>
		<span class="icon" style:color={icon.tone}><icon.icon size={14} /></span>
		<span class="name">{documentName(document)}</span>
		{#if layout === "wide"}
			<span class="muted">{kindColumn(document)}</span>
			<span class="tags">
				{#each document.tags.slice(0, 3) as tag (tag.name)}
					<span class="tag">{tag.name}</span>
				{/each}
			</span>
		{/if}
		{#if layout !== "narrow"}
			<span class="muted">{sourceCell(document, source)}</span>
		{/if}
		<span class="added">
			{#if document.status === "failed"}
				<span class="failed"><CircleAlert size={12} />Failed</span>
			{:else if document.status === "processing" && job?.state === "running"}
				<span class="running"><LoaderCircle size={12} class="yaa-spin" /></span>
				{job.progress === null
					? ""
					: `p. ${job.progress.done}/${job.progress.total}`}
			{:else if document.status === "processing"}
				Queued
			{:else}
				{age(document.addedAt, Date.now())}
			{/if}
		</span>
	</button>
</div>

<style>
.row {
	display: grid;
	grid-template-columns: var(--columns);
	column-gap: var(--spacing-2_5);
	align-items: center;
	height: calc(var(--spacing-row) + var(--spacing-1_5));
	padding: 0 var(--spacing-3_5);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	cursor: default;
	outline: none;
}
.pick {
	display: grid;
	grid-column: 1 / -1;
	grid-template-columns: subgrid;
	align-items: center;
	height: 100%;
	padding: 0;
	border: 0;
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: left;
	cursor: default;
}
/* The row's own ring shows the focus. */
.pick:focus-visible {
	outline: none;
}
.pick.ticking {
	grid-column: 2 / -1;
}
.row.focus::after {
	box-shadow: inset 0 0 0 1px var(--color-focus);
}
.icon {
	display: flex;
}
.name {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.muted,
.added {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.added {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	font-variant-numeric: tabular-nums;
}
.failed {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-state-error);
}
.running {
	display: flex;
	color: var(--color-state-running);
}
.tags {
	display: flex;
	gap: var(--spacing-1);
	overflow: hidden;
}
.tag {
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	font-size: var(--text-2xs);
	line-height: var(--leading-tight);
}
</style>
