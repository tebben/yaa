<script lang="ts">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";

// One search result: the icon in its own column, then the title, where it
// is from and its date on one line, and under them the body, cut to two
// lines unless selected (docs/design/mockups/Knowledge.png, B). A press
// selects it, a press on the selected one opens it. `menu` gives it a
// context menu.
let {
	icon,
	title,
	meta,
	date,
	selected,
	onselect,
	onopen,
	menu,
	children,
}: {
	icon: Snippet;
	title: string;
	meta: Snippet;
	date: string;
	selected: boolean;
	onselect(): void;
	onopen(): void;
	menu?: Attachment<HTMLElement>;
	children: Snippet;
} = $props();
</script>

<button
	type="button"
	class="card"
	class:selected
	aria-current={selected ? "true" : undefined}
	onclick={selected ? onopen : onselect}
	{@attach menu}
	{@attach (node) => {
		if (!selected) return;
		node.scrollIntoView({ block: "nearest" });
		// Focus follows the selection while it is on a result, so Enter
		// opens the one the list keys moved to.
		if (document.activeElement?.closest("[data-results]")) node.focus();
	}}
>
	<span class="icon">{@render icon()}</span>
	<span class="head">
		<span class="title">{title}</span>
		<span class="meta">{@render meta()}</span>
		<span class="date">{date}</span>
	</span>
	<span class="body">{@render children()}</span>
</button>

<style>
.card {
	display: grid;
	grid-template-columns: var(--spacing-4) 1fr;
	gap: var(--spacing-1) var(--spacing-2_5);
	width: 100%;
	margin-bottom: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3_5) var(--spacing-2_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	color: var(--color-text-soft);
	text-align: left;
	cursor: pointer;
}
.card.selected {
	border-color: var(--color-focus);
	background: var(--color-raised);
	row-gap: var(--spacing-1_5);
}
.icon {
	display: flex;
	align-items: center;
	height: var(--leading-tight);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	min-width: 0;
	height: var(--leading-tight);
}
.title {
	flex: none;
	max-width: 45%;
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.meta {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.date {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
.body {
	display: -webkit-box;
	grid-column: 2;
	overflow: hidden;
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
.selected .body {
	display: block;
	color: var(--color-text);
	font-size: var(--text-base);
	line-height: var(--leading-base);
}
</style>
