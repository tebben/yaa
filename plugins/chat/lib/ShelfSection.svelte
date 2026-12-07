<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import type { Snippet } from "svelte";

// One section of the chat shelf: a line that says what it holds, which folds
// its list in and out, with actions beside it. An open list scrolls within
// the room the shelf gives it.
let {
	summary,
	actions,
	children,
}: { summary: Snippet; actions?: Snippet; children: Snippet } = $props();

let open = $state(false);
</script>

<section class={{ open }}>
	<div class="head">
		<button
			type="button"
			class="summary"
			data-nav
			data-nav-primary
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<Icon icon={open ? ChevronDown : ChevronRight} />
			{@render summary()}
		</button>
		{@render actions?.()}
	</div>
	{#if open}
		<ul>
			{@render children()}
		</ul>
	{/if}
</section>

<style>
section {
	display: flex;
	flex: none;
	flex-direction: column;
	min-height: 0;
}

section.open {
	flex: 0 1 auto;
}

:global(section) + section {
	border-top: 1px solid var(--color-border);
}

.head {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	min-height: calc(var(--spacing-row) + var(--spacing-2));
	padding: 0 var(--spacing-1) 0 var(--spacing-3);
}

.summary {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	color: var(--color-text-soft);
	outline-color: var(--color-focus);
}

.summary :global(b) {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

.summary :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

ul {
	display: flex;
	flex-direction: column;
	min-height: 0;
	padding: 0 var(--spacing-1) var(--spacing-1);
	overflow-y: auto;
}
</style>
