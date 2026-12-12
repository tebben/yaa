<script lang="ts">
import { Lock, type LucideIcon } from "@lucide/svelte";
import { navPrimary, navRow } from "@yaa/ui/focus";

// A row of the drawer: a place to go when it has `onclick`, a line of
// information when not.
let {
	icon: Icon,
	label,
	detail,
	local = false,
	mono = false,
	selected = false,
	title,
	onclick,
}: {
	icon: LucideIcon;
	label: string;
	detail?: string | undefined;
	local?: boolean;
	mono?: boolean;
	selected?: boolean;
	title?: string;
	onclick?: () => void;
} = $props();
</script>

{#snippet content()}
	<span class="icon"><Icon size={14} /></span>
	<span class="label" class:mono>{label}</span>
	{#if local}
		<span class="icon"><Lock size={12} aria-label="local only" /></span>
	{/if}
	{#if detail !== undefined}
		<span class="detail">{detail}</span>
	{/if}
{/snippet}

{#if onclick}
	<button
		type="button"
		class="yaa-row row"
		class:selected
		aria-current={selected ? "page" : undefined}
		{onclick}
		{@attach navRow}
		{@attach navPrimary}
	>
		{@render content()}
	</button>
{:else}
	<div class="yaa-row row" {title}>{@render content()}</div>
{/if}

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	height: var(--spacing-control);
	padding: 0 var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
}
.row.selected {
	background: var(--color-selection);
	color: var(--color-text);
}
.icon {
	display: flex;
	flex: none;
	color: var(--color-text-muted);
}
.label {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.mono {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.detail {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
</style>
