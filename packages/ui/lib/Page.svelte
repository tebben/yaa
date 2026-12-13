<script lang="ts">
import type { Snippet } from "svelte";

// A page of a section, as the Knowledge mockup draws one
// (docs/design/mockups/Knowledge.png): a header bar with its title, a muted
// line after it and its actions at the end, then its content in a centred
// column that scrolls, which `scroller` is. `foot` stays under the
// scrolling part.
let {
	title,
	description = "",
	wide = false,
	scroller = $bindable(),
	actions,
	children,
	foot,
}: {
	title: string;
	description?: string;
	wide?: boolean;
	scroller?: HTMLElement | undefined;
	actions?: Snippet;
	children: Snippet;
	foot?: Snippet;
} = $props();
</script>

<section class="page" aria-label={title}>
	<header class="head">
		<h1 class="title">{title}</h1>
		{#if description !== ""}
			<span class="description">{description}</span>
		{/if}
		{#if actions}
			<span class="actions">{@render actions()}</span>
		{/if}
	</header>
	<div class="scroll" bind:this={scroller}>
		<div class="column" class:wide>{@render children()}</div>
	</div>
	{#if foot}
		{@render foot()}
	{/if}
</section>

<style>
.page {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2) 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	flex: none;
	max-width: 50%;
	margin: 0;
	overflow: hidden;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.description {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.actions {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	margin-left: auto;
}
.scroll {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
}
.column {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-4);
	width: var(--spacing-settings-page);
	max-width: 100%;
	margin: 0 auto;
	padding: var(--spacing-4);
}
.column.wide {
	width: var(--spacing-reading);
}
</style>
