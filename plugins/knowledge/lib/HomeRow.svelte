<script lang="ts">
import { ChevronRight, type LucideIcon } from "@lucide/svelte";
import type { Snippet } from "svelte";

// A row of a card on a space's home: an icon in its tone, a title and a
// line under it, then what is at its end. A row with `onopen` opens what
// it names and ends in a chevron.
let {
	icon: Icon,
	tone = "var(--color-text-soft)",
	title,
	meta,
	mono = false,
	onopen,
	end,
}: {
	icon: LucideIcon;
	tone?: string | undefined;
	title: string;
	meta?: string | undefined;
	mono?: boolean;
	onopen?: (() => void) | undefined;
	end?: Snippet;
} = $props();
</script>

{#snippet body()}
	<span class="icon" style:color={tone}><Icon size={14} /></span>
	<span class="text">
		<span class={["title", { mono }]}>{title}</span>
		{#if meta !== undefined && meta !== ""}
			<span class="meta">{meta}</span>
		{/if}
	</span>
	{#if end !== undefined}
		{@render end()}
	{/if}
	{#if onopen !== undefined}
		<ChevronRight size={12} class="chevron" />
	{/if}
{/snippet}

{#if onopen !== undefined}
	<button type="button" class="row open" onclick={onopen}>
		{@render body()}
	</button>
{:else}
	<div class="row">{@render body()}</div>
{/if}

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	width: 100%;
	min-height: var(--spacing-card-row);
	padding: 0 var(--spacing-3);
	border: 0;
	border-top: 1px solid var(--color-border);
	background: transparent;
	color: var(--color-text-soft);
	font: inherit;
	font-size: var(--text-sm);
	text-align: left;
	white-space: nowrap;
}
.row:first-child {
	border-top: 0;
}
.open {
	cursor: pointer;
}
.open:hover {
	background: var(--color-hover);
}
.icon {
	display: flex;
	flex: none;
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	padding: var(--spacing-1_5) 0;
	line-height: var(--leading-tight);
}
.title {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
}
.mono {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.meta {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
}
.row :global(.chevron) {
	flex: none;
	color: var(--color-text-muted);
}
</style>
