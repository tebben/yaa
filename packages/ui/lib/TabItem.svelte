<script lang="ts" generics="T extends Tab">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import TabClose from "./TabClose.svelte";
import type { Tab } from "./tab.ts";

// One tab of a strip: its button and its close button, and its context menu
// if it has one.
let {
	tab,
	icon,
	onselect,
	onclose,
	ondblclick,
	menu,
}: {
	tab: T;
	icon: Snippet<[T]>;
	onselect: () => void;
	onclose: () => void;
	ondblclick: () => void;
	menu?: Attachment<HTMLElement> | undefined;
} = $props();
</script>

<div
	class={[
		"tab yaa-tab",
		{ active: tab.active, italic: tab.italic, struck: tab.struck },
	]}
	{@attach menu}
>
	<button
		type="button"
		class="pick"
		role="tab"
		aria-selected={tab.active}
		title={tab.title}
		onclick={onselect}
		{ondblclick}
		onauxclick={(event) => {
			if (event.button === 1) onclose();
		}}
	>
		{@render icon(tab)}
		<span class="name">{tab.name}</span>
		{#if tab.detail}
			<span class="detail">{tab.detail}</span>
		{/if}
	</button>
	<TabClose
		label={tab.dot === undefined
			? `Close ${tab.name}`
			: `Close ${tab.name}, ${tab.dot}`}
		dotted={tab.dot !== undefined}
		concealed={!tab.active}
		onclick={onclose}
	/>
</div>

<style>
.tab {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	/* A strip narrower than one tab cuts its name short, not the tab. */
	max-width: min(var(--spacing-tab), 100%);
	box-shadow: inset 0 var(--spacing-0_5) 0 var(--yaa-tab-line, transparent);
	padding-right: var(--spacing-1_5);
	border-right: 1px solid
		color-mix(in srgb, var(--color-border) 75%, transparent);
	color: var(--color-text-muted);
}

.tab:hover {
	color: var(--color-text-soft);
}

/* The shown tab has a line along its top, in the accent while its panel is
   focused, which the grid says (dock.css). */
.active,
.active:hover {
	--yaa-tab-line: var(--yaa-panel-line, var(--color-border-strong));
	background: var(--color-surface);
	color: var(--color-text);
}

.pick {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	height: 100%;
	padding-left: var(--spacing-3);
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	white-space: nowrap;
	outline: none;
}

.active .pick {
	font-weight: var(--font-weight-medium);
}

.pick :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.name,
.detail {
	overflow: hidden;
	text-overflow: ellipsis;
}

/* The folder gives way before the name does. */
.name {
	flex: 0 1 auto;
	min-width: 0;
}

.detail {
	flex: 0 1000 auto;
	min-width: 0;
}

/* Italic letters lean past their box, which would clip them. */
.italic .name {
	padding-right: 1px;
	font-style: italic;
}

.struck .name {
	text-decoration: line-through;
}

.pick:focus-visible .name {
	outline: 1px solid var(--color-focus);
}

.detail {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
