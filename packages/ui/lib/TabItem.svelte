<script lang="ts">
import type { Snippet } from "svelte";
import TabClose from "./TabClose.svelte";
import type { Tab } from "./tab.ts";

// One tab of a strip: its button and its close button.
let {
	tab,
	icon,
	onselect,
	onclose,
	ondblclick,
}: {
	tab: Tab;
	icon: Snippet<[Tab]>;
	onselect: () => void;
	onclose: () => void;
	ondblclick: () => void;
} = $props();
</script>

<div
	class={[
		"tab yaa-tab",
		{ active: tab.active, italic: tab.italic, struck: tab.struck },
	]}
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
	padding-right: var(--spacing-1_5);
	border-right: 1px solid var(--color-border);
	color: var(--color-text-muted);
}

.tab:hover {
	color: var(--color-text-soft);
}

.active,
.active:hover {
	background: var(--color-surface);
	color: var(--color-text);
}

.pick {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: 100%;
	padding-left: var(--spacing-3);
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	white-space: nowrap;
	outline: none;
}

.pick :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.italic .name {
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
