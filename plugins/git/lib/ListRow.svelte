<script lang="ts">
import type { Snippet } from "svelte";
import type { HTMLButtonAttributes } from "svelte/elements";

// One line of the panel's list: a button that fills it, which the list keys
// move to, what can be done with it while pointed at or focused, and a mark
// at the end.
let {
	children,
	actions,
	mark,
	depth = 0,
	...button
}: {
	children: Snippet;
	actions?: Snippet;
	mark?: Snippet;
	depth?: number;
} & HTMLButtonAttributes = $props();
</script>

<div class="row" style:--depth={depth}>
	<button class="main" type="button" {...button}>
		{@render children()}
	</button>
	{#if actions}
		<span class="actions">{@render actions()}</span>
	{/if}
	{@render mark?.()}
</div>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-row);
	padding-right: var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

.row:hover,
.row:focus-within {
	background: var(--color-hover);
	color: var(--color-text);
}

.main {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-1_5);
	align-self: stretch;
	min-width: 0;
	padding-left: calc(var(--spacing-3) + var(--depth) * var(--spacing-3));
	overflow: hidden;
	text-align: left;
	white-space: nowrap;
	outline: none;
}

.actions {
	display: none;
	gap: var(--spacing-0_5);
}

.row:hover .actions,
.row:focus-within .actions {
	display: flex;
}
</style>
