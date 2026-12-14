<script lang="ts">
import { Lock, type LucideIcon } from "@lucide/svelte";
import { navPrimary, navRow } from "@yaa/ui/focus";

// A place in the drawer, with a muted count or note at its end and a lock
// when what it opens is local only. An `attention` count waits on the user,
// as a badge.
let {
	icon: Icon,
	label,
	detail,
	local = false,
	attention = false,
	selected = false,
	title,
	onclick,
}: {
	icon: LucideIcon;
	label: string;
	detail?: string | undefined;
	local?: boolean;
	attention?: boolean;
	selected?: boolean;
	title?: string;
	onclick: () => void;
} = $props();
</script>

<button
	type="button"
	class="yaa-row row"
	class:yaa-row-selected={selected}
	class:selected
	aria-current={selected ? "page" : undefined}
	{title}
	{onclick}
	{@attach navRow}
	{@attach navPrimary}
>
	<span class="icon"><Icon size={14} /></span>
	<span class="label">{label}</span>
	{#if local}
		<span class="icon"><Lock size={12} aria-label="local only" /></span>
	{/if}
	{#if detail !== undefined}
		<span class="detail" class:attention>{detail}</span>
	{/if}
</button>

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
.detail {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.attention {
	min-width: var(--spacing-4);
	padding: 0 var(--spacing-1);
	border-radius: var(--radius-control);
	background: var(--color-state-attention);
	color: var(--color-chrome);
	font-weight: var(--font-weight-semibold);
	text-align: center;
}
</style>
