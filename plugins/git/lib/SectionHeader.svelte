<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import type { Snippet } from "svelte";

// A section's heading, which folds it and sticks while its rows scroll.
// `actions` show while the heading is pointed at or has focus.
let {
	title,
	count,
	open,
	ontoggle,
	actions,
}: {
	title: string;
	count: number;
	open: boolean;
	ontoggle: () => void;
	actions?: Snippet | undefined;
} = $props();
</script>

<div class="header">
	<h3>
		<button type="button" aria-expanded={open} onclick={ontoggle}>
			<Icon icon={open ? ChevronDown : ChevronRight} class="size-3.5" />
			{title}
		</button>
	</h3>
	<span class="actions">{@render actions?.()}</span>
	<span class="count">{count}</span>
</div>

<style>
.header {
	position: sticky;
	top: 0;
	z-index: 1;
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-control);
	padding-right: var(--spacing-3);
	padding-left: var(--spacing-3);
	background: var(--color-surface);
}

h3 {
	flex: 1;
	min-width: 0;
}

h3 button {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	width: 100%;
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
	white-space: nowrap;
	outline-color: var(--color-focus);
}

.actions {
	display: none;
	gap: var(--spacing-0_5);
}

.header:hover .actions,
.header:focus-within .actions {
	display: flex;
}

.count {
	flex: none;
	min-width: var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: center;
}
</style>
