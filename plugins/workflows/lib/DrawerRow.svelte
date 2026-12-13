<script lang="ts">
import type { LucideIcon } from "@lucide/svelte";
import { navPrimary, navRow } from "@yaa/ui/focus";

// A place in the drawer, with a muted count or note at its end, in the
// attention colour when something waits on the user.
let {
	icon: Icon,
	label,
	detail,
	urgent = false,
	selected = false,
	title,
	onclick,
}: {
	icon: LucideIcon;
	label: string;
	detail?: string | undefined;
	urgent?: boolean;
	selected?: boolean;
	title?: string | undefined;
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
	{#if detail !== undefined}
		<span class="detail" class:urgent>{detail}</span>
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
.detail.urgent {
	color: var(--color-state-attention);
}
</style>
