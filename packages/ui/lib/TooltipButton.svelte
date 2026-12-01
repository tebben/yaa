<script lang="ts">
import { Tooltip } from "bits-ui";
import type { Snippet } from "svelte";
import type { HTMLButtonAttributes } from "svelte/elements";
import Kbd from "./Kbd.svelte";

// A button with a tooltip naming it, with its shortcut beside the name. The
// tooltip is the pointer's: it shows only once the pointer moves over the
// button, never because focus arrived or the button appeared under a resting
// pointer (docs/design/ui.md).
let {
	label,
	shortcut,
	side,
	children,
	onpointermove,
	onpointerdown,
	onpointerleave,
	...button
}: {
	label: string;
	shortcut: readonly string[] | undefined;
	side: "top" | "right" | "bottom" | "left";
	children: Snippet;
} & Omit<HTMLButtonAttributes, "id" | "type" | "tabindex" | "disabled"> & {
		disabled?: boolean;
	} = $props();

let pointed = $state(false);
</script>

<Tooltip.Root>
	<Tooltip.Trigger
		{...button}
		onpointermove={(event) => {
			pointed = true;
			onpointermove?.(event);
		}}
		onpointerdown={(event) => {
			pointed = false;
			onpointerdown?.(event);
		}}
		onpointerleave={(event) => {
			pointed = false;
			onpointerleave?.(event);
		}}
	>
		{@render children()}
	</Tooltip.Trigger>
	{#if pointed}
		<Tooltip.Portal>
			<Tooltip.Content
				{side}
				class="data-[side=bottom]:my-1 data-[side=left]:mx-1 data-[side=right]:mx-1 data-[side=top]:my-1 z-50 flex items-center gap-2 rounded-control border border-border bg-overlay px-2 py-1 text-sm text-text shadow-overlay"
			>
				{label}
				{#if shortcut}
					<Kbd keys={shortcut} />
				{/if}
			</Tooltip.Content>
		</Tooltip.Portal>
	{/if}
</Tooltip.Root>
