<script lang="ts">
import { Tooltip } from "bits-ui";
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import Kbd from "./Kbd.svelte";

// A section button in the persistent left rail: a square 32px icon button
// whose active state gets a quiet selection tint and whose tooltip opens right.
let {
	icon,
	label,
	shortcut,
	current = false,
	onclick,
}: {
	icon: IconSource;
	label: string;
	shortcut?: readonly string[] | undefined;
	current?: boolean;
	onclick: () => void;
} = $props();
</script>

<Tooltip.Root>
	<Tooltip.Trigger
		class="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-[current=page]:bg-selection aria-[current=page]:text-text"
		aria-label={label}
		aria-current={current ? "page" : undefined}
		{onclick}
	>
		<Icon {icon} class="size-4" />
	</Tooltip.Trigger>
	<Tooltip.Portal>
		<Tooltip.Content
			side="right"
			class="mx-1 z-50 flex items-center gap-2 rounded-control border border-border bg-overlay px-2 py-1 text-sm text-text shadow-overlay"
		>
			{label}
			{#if shortcut}
				<Kbd keys={shortcut} />
			{/if}
		</Tooltip.Content>
	</Tooltip.Portal>
</Tooltip.Root>
