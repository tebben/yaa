<script lang="ts">
import { Popover } from "bits-ui";
import type { Snippet } from "svelte";
import { portalTarget } from "./portal-target.ts";

// A button that opens a panel of controls beside it, such as a chat's list
// of what its agent loads. Focus moves to the panel's first row control
// (`data-nav-primary`), else its first control; Escape or a click outside
// closes it and gives focus back to the button.
let {
	label,
	open = $bindable(false),
	side = "top",
	class: className = "",
	panel,
	children,
}: {
	// Names the button and the panel.
	label: string;
	open?: boolean;
	side?: "top" | "bottom";
	// The button's look.
	class?: string;
	panel: Snippet;
	children: Snippet;
} = $props();

let trigger = $state<HTMLElement | null>(null);
let content = $state<HTMLElement | null>(null);

const focusFirstRow = (event: Event) => {
	const first = content?.querySelector<HTMLElement>(
		"[data-nav-primary] :is(button, input)",
	);
	if (first === null || first === undefined) return;
	event.preventDefault();
	first.focus();
};
</script>

<Popover.Root bind:open>
	<Popover.Trigger bind:ref={trigger} aria-label={label} class={className}>
		{@render children()}
	</Popover.Trigger>
	<Popover.Portal to={portalTarget(trigger)}>
		<Popover.Content
			bind:ref={content}
			onOpenAutoFocus={focusFirstRow}
			{side}
			align="end"
			sideOffset={6}
			collisionPadding={8}
			aria-label={label}
			class="z-50 flex max-h-(--bits-popover-content-available-height) w-(--spacing-context-popover) max-w-(--bits-popover-content-available-width) flex-col overflow-hidden rounded-overlay border border-border-strong bg-overlay text-sm text-text-soft shadow-overlay outline-none"
		>
			{@render panel()}
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
