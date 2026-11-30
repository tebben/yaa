<script lang="ts">
import { ContextMenu } from "bits-ui";
import type { Snippet } from "svelte";
import { arrowLikeKeys } from "./menu-keys.ts";

// Actions on what it wraps, from a right click or the menu key. J and K,
// Ctrl N and Ctrl P move like the arrows, as in the app's lists.
let {
	label,
	items,
	children,
}: {
	label: string;
	items: readonly { label: string; disabled?: boolean; run: () => void }[];
	children: Snippet;
} = $props();
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger class="flex"> {@render children()} </ContextMenu.Trigger>
	<ContextMenu.Portal>
		<ContextMenu.Content
			aria-label={label}
			onkeydown={arrowLikeKeys}
			class="z-50 min-w-(--spacing-field) rounded-overlay border border-border-strong bg-overlay p-1 text-sm shadow-overlay outline-none"
		>
			{#each items as item (item.label)}
				<ContextMenu.Item
					disabled={item.disabled ?? false}
					onSelect={item.run}
					class="flex cursor-pointer items-center rounded-control px-2 py-1.5 text-text outline-none data-disabled:cursor-default data-disabled:text-text-muted data-highlighted:bg-selection"
				>
					{item.label}
				</ContextMenu.Item>
			{/each}
		</ContextMenu.Content>
	</ContextMenu.Portal>
</ContextMenu.Root>
