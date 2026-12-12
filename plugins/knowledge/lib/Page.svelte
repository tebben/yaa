<script lang="ts">
import type { Snippet } from "svelte";

// A view as a page, the way Settings lays one out: a title with one line
// under it and the view's actions beside it, then its content in a centred
// column that scrolls. `foot` stays under the scrolling part.
let {
	title,
	description = "",
	wide = false,
	actions,
	children,
	foot,
}: {
	title: string;
	description?: string;
	wide?: boolean;
	actions?: Snippet;
	children: Snippet;
	foot?: Snippet;
} = $props();
</script>

<section class="page" aria-label={title}>
	<div class="scroll">
		<div class="column" class:wide>
			<header class="head">
				<div class="titles">
					<h1 class="title">{title}</h1>
					{#if description !== ""}
						<p class="description">{description}</p>
					{/if}
				</div>
				{#if actions}
					<div class="actions">{@render actions()}</div>
				{/if}
			</header>
			{@render children()}
		</div>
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
.scroll {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	scrollbar-gutter: stable both-edges;
}
.column {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-4);
	width: var(--spacing-settings-page);
	max-width: 100%;
	margin: 0 auto;
	padding: var(--spacing-4_5);
}
.column.wide {
	width: var(--spacing-reading);
}
.head {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-3);
	padding-top: var(--spacing-2);
}
.titles {
	flex: 1;
	min-width: 0;
}
.title {
	margin: 0;
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-title);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.description {
	margin: 0;
	color: var(--color-text-soft);
}
.actions {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
}
</style>
