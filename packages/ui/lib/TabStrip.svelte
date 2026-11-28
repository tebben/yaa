<script lang="ts">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import TabItem from "./TabItem.svelte";
import type { Tab } from "./tab.ts";

// Tabs for a panel's header, such as open files. A middle click or a tab's
// close button closes it; the active tab is scrolled into view. `icon` draws
// each tab's icon, `empty` takes the tabs' place when there are none, and
// `after` follows them.
let {
	tabs,
	label,
	icon,
	empty,
	onselect,
	onclose,
	ondblclick,
	after,
}: {
	tabs: readonly Tab[];
	// Names the list for screen readers.
	label: string;
	icon: Snippet<[Tab]>;
	empty: string;
	onselect: (id: string) => void;
	onclose: (id: string) => void;
	ondblclick?: (id: string) => void;
	after?: Snippet;
} = $props();

const activeId = $derived(tabs.find((tab) => tab.active)?.id);
// Only when another tab becomes the active one: any other change to the tabs,
// such as one getting unsaved text, leaves the strip where it was scrolled.
const revealActive: Attachment<HTMLElement> = (list) => {
	if (activeId === undefined) return;
	list
		.querySelector(".active")
		?.scrollIntoView({ block: "nearest", inline: "nearest" });
};
</script>

<div class="strip">
	<div class="tabs" role="tablist" aria-label={label} {@attach revealActive}>
		{#each tabs as tab (tab.id)}
			<TabItem
				{tab}
				{icon}
				onselect={() => onselect(tab.id)}
				onclose={() => onclose(tab.id)}
				ondblclick={() => ondblclick?.(tab.id)}
			/>
		{:else}
			<span class="none">{empty}</span>
		{/each}
	</div>
	{#if after}
		<div class="after">{@render after()}</div>
	{/if}
</div>

<style>
.strip {
	display: flex;
	height: 100%;
	min-width: 0;
}

.tabs {
	display: flex;
	min-width: 0;
	overflow-x: auto;
	scrollbar-width: none;
}

.after {
	display: flex;
	flex: none;
	align-items: center;
	padding: 0 var(--spacing-1);
}

.none {
	align-self: center;
	padding-left: var(--spacing-3);
	font-weight: var(--font-weight-medium);
}
</style>
