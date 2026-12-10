<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import { type Snippet, tick } from "svelte";

// A section's heading, which folds it and stacks with the other headings
// while rows scroll between them. `actions` show while pointed at or focused.
let {
	section,
	title,
	count,
	open,
	top = 0,
	bottom = 0,
	stacked = true,
	ontoggle,
	actions,
}: {
	section: string;
	title: string;
	count: number;
	open: boolean;
	top?: number;
	bottom?: number;
	stacked?: boolean;
	ontoggle: () => void;
	actions?: Snippet | undefined;
} = $props();

let header: HTMLDivElement | undefined;

const toggle = async () => {
	const opening = !open;
	ontoggle();
	if (!opening) return;
	await tick();
	// The first row, which a virtual list keeps rendered.
	header?.nextElementSibling?.querySelector("li")?.scrollIntoView({
		block: "nearest",
	});
};
</script>

<div
	bind:this={header}
	class={["header", { stacked, subsequent: top > 0 }]}
	data-section-header={section}
	style:--stack-top={top}
	style:--stack-bottom={bottom}
>
	<h3>
		<button
			type="button"
			data-nav-primary
			aria-expanded={open}
			onclick={toggle}
		>
			<Icon
				icon={open ? ChevronDown : ChevronRight}
				class="size-3.5 shrink-0"
			/>
			<span class="title">{title}</span>
		</button>
	</h3>
	<span class="actions">{@render actions?.()}</span>
	<span class="count">{count}</span>
</div>

<style>
.header {
	position: relative;
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-control);
	padding-right: var(--spacing-3);
	padding-left: var(--spacing-3);
	background: var(--color-surface);
}

.stacked {
	position: sticky;
	top: calc(var(--stack-top) * var(--spacing-control));
	bottom: calc(var(--stack-bottom) * var(--spacing-control));
	z-index: calc(10 - var(--stack-top));
}

.subsequent {
	border-top: 1px solid color-mix(in srgb, var(--color-border) 75%, transparent);
}

/* Fades scrolling rows before they meet a stacked section heading. */
.stacked.subsequent::before {
	content: "";
	position: absolute;
	right: 0;
	bottom: 100%;
	left: 0;
	height: var(--spacing-2);
	background: linear-gradient(to top, var(--color-surface), transparent);
	pointer-events: none;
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
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
	white-space: nowrap;
	outline-color: var(--color-focus);
}

h3 button:hover {
	color: var(--color-text-soft);
}

.title {
	overflow: hidden;
	text-overflow: ellipsis;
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
	font-variant-numeric: tabular-nums;
	text-align: center;
}
</style>
