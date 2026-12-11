<script lang="ts">
import { Popover } from "bits-ui";
import type { Snippet } from "svelte";
import { portalTarget } from "./portal-target.ts";

// A button with a card of detail, such as a footer item's. The card shows
// while the pointer rests on the button, and a click or Enter keeps it open
// with focus in it, for what it holds to be used; Escape or a click outside
// closes it. Only a kept card takes focus.
let {
	label,
	side,
	card,
	children,
}: {
	// Names the button and the card.
	label: string;
	side: "top" | "bottom";
	card: Snippet;
	children: Snippet;
} = $props();

let open = $state(false);
// Whether a click or key opened the card, rather than the pointer.
let kept = $state(false);
let trigger = $state<HTMLElement | null>(null);
</script>

<Popover.Root
	bind:open
	onOpenChange={(next) => {
		if (!next) kept = false;
	}}
>
	<Popover.Trigger
		bind:ref={trigger}
		aria-label={label}
		openOnHover
		openDelay={300}
		onclick={() => {
			kept = true;
		}}
		onkeydown={(event) => {
			if (event.key === "Enter" || event.key === " ") kept = true;
		}}
	>
		{@render children()}
	</Popover.Trigger>
	<Popover.Portal to={portalTarget(trigger)}>
		<Popover.Content
			{side}
			align="end"
			sideOffset={6}
			aria-label={label}
			onOpenAutoFocus={(event) => {
				if (!kept) event.preventDefault();
			}}
			class="z-50 w-(--spacing-key-menu) overflow-hidden rounded-overlay border border-border-strong bg-overlay text-xs text-text-soft shadow-overlay outline-none"
		>
			{@render card()}
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
