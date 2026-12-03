<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import { type Snippet, tick } from "svelte";

// A section's heading, which folds it and stacks with the other headings
// while rows scroll between them. `actions` show while pointed at or focused.
let {
	title,
	count,
	open,
	top = 0,
	bottom = 0,
	ontoggle,
	actions,
}: {
	title: string;
	count: number;
	open: boolean;
	top?: number;
	bottom?: number;
	ontoggle: () => void;
	actions?: Snippet | undefined;
} = $props();

let header: HTMLDivElement | undefined;

const toggle = async () => {
	const opening = !open;
	ontoggle();
	if (!opening) return;
	await tick();
	header?.nextElementSibling?.firstElementChild?.scrollIntoView({
		block: "nearest",
	});
};
</script>

<div
	bind:this={header}
	class={["header", { first: top === 0 }]}
	style:--stack-top={top}
	style:--stack-bottom={bottom}
>
	<h3>
		<button type="button" aria-expanded={open} onclick={toggle}>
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
	top: calc(var(--stack-top) * var(--spacing-control));
	bottom: calc(var(--stack-bottom) * var(--spacing-control));
	z-index: 1;
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-control);
	padding-right: var(--spacing-3);
	padding-left: var(--spacing-3);
	border-top: 1px solid var(--color-border);
	background: var(--color-surface);
}

.first {
	border-top: none;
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
