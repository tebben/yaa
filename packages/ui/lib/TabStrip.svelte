<script lang="ts" generics="T extends Tab">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import TabItem from "./TabItem.svelte";
import TabPager from "./TabPager.svelte";
import type { Tab } from "./tab.ts";
import { createTabScroll } from "./tab-scroll.svelte.ts";

// Tabs for a panel's header, such as open files: a middle click or the close
// button closes one, the active one stays in sight, and those that do not fit
// move by whole tabs with a pager, or `wrap` into rows. `icon`, `empty`, `after`
// and `menu`: a tab's icon, what shows with none, what follows, its menu.
let {
	tabs,
	label,
	icon,
	empty,
	wrap = false,
	onselect,
	onclose,
	ondblclick,
	menu,
	after,
}: {
	tabs: readonly T[];
	// Names the list for screen readers.
	label: string;
	icon: Snippet<[T]>;
	empty: string;
	wrap?: boolean;
	onselect: (id: string) => void;
	onclose: (id: string) => void;
	ondblclick?: (id: string) => void;
	menu?: ((id: string) => Attachment<HTMLElement>) | undefined;
	after?: Snippet;
} = $props();

const scroll = createTabScroll(
	() => tabs.find((tab) => tab.active)?.id,
	() => wrap,
);
</script>

<div class={["yaa-tab-strip", { wrap }]}>
	<div class="tabs" role="tablist" aria-label={label} {@attach scroll.attach}>
		{#each tabs as tab (tab.id)}
			<TabItem
				{tab}
				{icon}
				onselect={() => onselect(tab.id)}
				onclose={() => onclose(tab.id)}
				ondblclick={() => ondblclick?.(tab.id)}
				menu={menu?.(tab.id)}
			/>
		{:else}
			<span class="none">{empty}</span>
		{/each}
	</div>
	{#if scroll.overflow}
		<TabPager {...scroll.hidden} onpage={scroll.page} />
	{/if}
	{#if after}
		<div class="after">{@render after()}</div>
	{/if}
</div>

<style>
.yaa-tab-strip {
	display: flex;
	height: 100%;
	min-width: 0;
}

/* Moved by the strip alone, a whole tab at a time. */
.tabs {
	display: flex;
	min-width: 0;
	overflow: hidden;
}

/* Room after the last tab, so the strip can start on a whole tab there too.
   An item of its own: padding would narrow what the tabs' widest is taken
   from. */
.tabs::after {
	content: "";
	flex: none;
	width: var(--yaa-tab-end, 0);
}

.wrap .tabs::after {
	content: none;
}

/* A line above each row parts it from the one before; the first row's is
   cut off. */
.wrap .tabs {
	flex: 1;
	flex-wrap: wrap;
	row-gap: 1px;
	/* Whole rows, at most five and less than half of a short panel. */
	max-height: clamp(
		var(--spacing-panel-header),
		round(
			down,
			calc(var(--yaa-panel-height, 100vh) * 0.4),
			var(--spacing-panel-header)
		),
		calc(var(--spacing-panel-header) * 5)
	);
	overflow-y: auto;
}

/* Each row's tabs share its width. */
.wrap .tabs :global(.yaa-tab) {
	flex-grow: 1;
	max-width: 100%;
	height: calc(var(--spacing-panel-header) - 1px);
	box-shadow:
		inset 0 var(--spacing-0_5) 0 var(--yaa-tab-line, transparent),
		0 -1px 0 var(--color-border);
}

.after {
	display: flex;
	flex: none;
	align-self: flex-start;
	align-items: center;
	height: calc(var(--spacing-panel-header) - 1px);
	padding: 0 var(--spacing-1);
}

.none {
	align-self: center;
	padding-left: var(--spacing-3);
	font-weight: var(--font-weight-medium);
}
</style>
