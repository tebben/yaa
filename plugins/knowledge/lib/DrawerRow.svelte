<script lang="ts">
import {
	ChevronDown,
	ChevronRight,
	CircleAlert,
	Lock,
	type LucideIcon,
} from "@lucide/svelte";
import { navPrimary, navRow } from "@yaa/ui/focus";

// A place in the drawer, with a muted count at its end, a lock when what it
// opens is private and a red mark when it needs attention. A space's row
// has a chevron that shows its sources, Uploads and Facts under it, as
// `child` rows. A `badge` count waits on the user.
let {
	icon: Icon,
	label,
	detail,
	locked = false,
	failing = false,
	badge = false,
	selected = false,
	child = false,
	expanded,
	ontoggle,
	onclick,
}: {
	icon: LucideIcon;
	label: string;
	detail?: string | undefined;
	locked?: boolean;
	failing?: boolean;
	badge?: boolean;
	selected?: boolean;
	child?: boolean;
	expanded?: boolean | undefined;
	ontoggle?: () => void;
	onclick: () => void;
} = $props();
</script>

<div class={["yaa-row row", { "yaa-row-selected": selected, selected, child }]}>
	{#if expanded !== undefined}
		<button
			type="button"
			class="chevron"
			aria-label={expanded
				? `Hide ${label}'s sources`
				: `Show ${label}'s sources`}
			aria-expanded={expanded}
			onclick={ontoggle}
		>
			{#if expanded}
				<ChevronDown size={12} />
			{:else}
				<ChevronRight size={12} />
			{/if}
		</button>
	{/if}
	<button
		type="button"
		class="main"
		aria-current={selected ? "page" : undefined}
		{onclick}
		{@attach navRow}
		{@attach navPrimary}
	>
		<span class="icon"><Icon size={child ? 13 : 14} /></span>
		<span class="label">{label}</span>
		{#if failing}
			<span class="failing"><CircleAlert size={12} aria-label="Failed" /></span>
		{/if}
		{#if locked}
			<span class="icon"><Lock size={12} aria-label="Private" /></span>
		{/if}
		{#if detail !== undefined}
			<span class={["detail", { badge }]}>{detail}</span>
		{/if}
	</button>
</div>

<style>
.row {
	position: relative;
	display: flex;
	align-items: center;
	height: calc(var(--spacing-control) + 2px);
	padding: 0 var(--spacing-1);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.row.selected {
	color: var(--color-text);
}
.row.child {
	height: calc(var(--spacing-row) + 2px);
	font-size: var(--text-xs);
}
.chevron {
	position: absolute;
	left: var(--spacing-1);
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--spacing-4);
	height: 100%;
	color: var(--color-text-muted);
}
.main {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	height: 100%;
	padding: 0 var(--spacing-2);
	color: inherit;
	text-align: left;
}
.row:has(.chevron) .main {
	padding-left: var(--spacing-4);
}
.child .main {
	padding-left: calc(var(--spacing-4) + var(--spacing-3_5));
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
.failing {
	display: flex;
	color: var(--color-state-error);
}
.detail {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.badge {
	min-width: var(--spacing-4);
	padding: 0 var(--spacing-1_5);
	border-radius: var(--radius-control);
	background: var(--color-state-attention);
	color: var(--color-chrome);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	text-align: center;
}
</style>
