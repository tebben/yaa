<script lang="ts">
import { ContextMenu } from "bits-ui";
import type { Snippet } from "svelte";
import { arrowLikeKeys } from "./arrow-like-keys.ts";
import type { ContextMenuItem } from "./context-menu-item.ts";

// Actions on what it wraps, from a right click, or the Menu key or Shift F10
// on what has focus inside it. `items` is asked as the menu opens, with the
// event, after the elements inside had it, so they can say what it opened on.
// With no items no menu opens, and one that is open closes. A line parts items of different groups, and a
// dangerous item is red. J and
// K, Ctrl N and Ctrl P move like the arrows, as in the app's lists. Once it
// closes, focus goes back to where it was, then the chosen item runs, then
// `onclose`.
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
let open = $state(false);
</script>

<ContextMenu.Root bind:open>
	<ContextMenu.Trigger
		class={className}
		oncontextmenu={(event: MouseEvent) => {
			const next = items(event);
			if (next.length === 0) {
				// Where nothing applies, a menu that is open closes.
				event.preventDefault();
				open = false;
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
			class="z-50 w-max rounded-overlay border border-border-strong bg-overlay p-1 text-sm shadow-overlay outline-none"
		>
			{#each shown as item, index (item.label)}
				{#if index > 0 && item.group !== shown[index - 1]?.group}
					<ContextMenu.Separator
						class="-mx-1 my-1 border-t border-border-strong"
					/>
				{/if}
				<ContextMenu.Item
					disabled={item.disabled ?? false}
					onSelect={() => (chosen = item)}
					class={[
						"flex h-row cursor-pointer items-center justify-between gap-4 rounded-chip px-2 outline-none data-disabled:cursor-default data-disabled:text-text-muted data-highlighted:bg-selection",
						item.danger
							? "text-tone-red"
							: "text-text-soft data-highlighted:text-text",
					]}
				>
					{item.label}
					{#if item.keys}
						<!-- As key caps are spaced, without the caps. -->
						<span class="inline-flex gap-1 text-xs text-text-muted">
							{#each item.keys as key, index (index)}
								<span>{key}</span>
							{/each}
						</span>
					{/if}
				</ContextMenu.Item>
			{/each}
		</ContextMenu.Content>
	</ContextMenu.Portal>
</ContextMenu.Root>
