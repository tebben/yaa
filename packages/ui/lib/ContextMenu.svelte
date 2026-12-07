<script lang="ts">
import { ContextMenu } from "bits-ui";
import type { Snippet } from "svelte";
import type { ContextMenuItem } from "./context-menu-item.ts";
import Kbd from "./Kbd.svelte";
import { arrowLikeKeys } from "./menu-keys.ts";

// Actions on what it wraps, from a right click, or the Menu key or Shift F10
// on what has focus inside it. `items` is asked as the menu opens, with the
// event, after the element it opened on had it, so one menu can wrap a whole
// list whose rows select themselves first, or look at where it opened. With no items no menu opens. J and K, Ctrl N
// and Ctrl P move like the arrows, as in the app's lists. Once it closes,
// focus goes back to where it was, then the chosen item runs, then `onclose`.
let {
	label,
	items,
	onclose,
	class: className = "flex",
	children,
}: {
	label: string;
	items: (event: MouseEvent) => readonly ContextMenuItem[];
	onclose?: (() => void) | undefined;
	class?: string | undefined;
	children: Snippet;
} = $props();

let shown = $state.raw<readonly ContextMenuItem[]>([]);
let returnTo: HTMLElement | undefined;
let chosen: ContextMenuItem | undefined;
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger
		class={className}
		oncontextmenu={(event: MouseEvent) => {
			const next = items(event);
			if (next.length === 0) {
				event.preventDefault();
				return;
			}
			shown = next;
			chosen = undefined;
			returnTo =
				document.activeElement instanceof HTMLElement
					? document.activeElement
					: undefined;
		}}
	>
		{@render children()}
	</ContextMenu.Trigger>
	<ContextMenu.Portal>
		<ContextMenu.Content
			aria-label={label}
			onkeydown={arrowLikeKeys}
			onCloseAutoFocus={(event) => {
				event.preventDefault();
				returnTo?.focus({ preventScroll: true });
				returnTo = undefined;
				const item = chosen;
				chosen = undefined;
				item?.run();
				onclose?.();
			}}
			class="z-50 min-w-(--spacing-field) rounded-overlay border border-border-strong bg-overlay p-1 text-sm shadow-overlay outline-none"
		>
			{#each shown as item (item.label)}
				<ContextMenu.Item
					disabled={item.disabled ?? false}
					onSelect={() => (chosen = item)}
					class="flex cursor-pointer items-center justify-between gap-4 rounded-control px-2 py-1.5 text-text outline-none data-disabled:cursor-default data-disabled:text-text-muted data-highlighted:bg-selection"
				>
					{item.label}
					{#if item.keys}
						<Kbd keys={item.keys} />
					{/if}
				</ContextMenu.Item>
			{/each}
		</ContextMenu.Content>
	</ContextMenu.Portal>
</ContextMenu.Root>
