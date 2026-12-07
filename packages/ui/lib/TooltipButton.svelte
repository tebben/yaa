<script lang="ts">
import { Tooltip } from "bits-ui";
import type { Snippet } from "svelte";
import type { HTMLButtonAttributes } from "svelte/elements";
import Kbd from "./Kbd.svelte";
import { portalTarget } from "./portal-target.ts";

// A button with a tooltip naming it, with its shortcut beside the name and
// any detail below; a long name wraps at the `tooltip` width. The tooltip is
// the pointer's: it shows only once the pointer moves over the button, never
// because focus arrived or the button appeared under a resting pointer
// (docs/design/ui.md).
let {
	label,
	shortcut,
	side,
	detail,
	children,
	onpointermove,
	onpointerdown,
	onpointerleave,
	...button
}: {
	label: string;
	shortcut: readonly string[] | undefined;
	side: "top" | "right" | "bottom" | "left";
	detail?: Snippet;
	children: Snippet;
} & Omit<HTMLButtonAttributes, "id" | "type" | "tabindex" | "disabled"> & {
		disabled?: boolean;
	} = $props();

let pointed = $state(false);
let trigger = $state<HTMLElement | null>(null);
</script>

<Tooltip.Root>
	<Tooltip.Trigger
		{...button}
		bind:ref={trigger}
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
		<Tooltip.Portal to={portalTarget(trigger)}>
			<Tooltip.Content
				{side}
				class="data-[side=bottom]:my-1 data-[side=left]:mx-1 data-[side=right]:mx-1 data-[side=top]:my-1 z-50 flex max-w-tooltip flex-col gap-1 rounded-control border border-border bg-overlay px-2 py-1 text-sm text-text shadow-overlay"
			>
				<span class="flex items-center gap-2">
					{label}
					{#if shortcut}
						<Kbd keys={shortcut} />
					{/if}
				</span>
				{@render detail?.()}
			</Tooltip.Content>
		</Tooltip.Portal>
	{/if}
</Tooltip.Root>
