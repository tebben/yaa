<script lang="ts">
import { Tooltip } from "bits-ui";
import Kbd from "./Kbd.svelte";

// A view in the header: its number, and its name in a tooltip and to screen
// readers (docs/design/ui.md).
let {
	number,
	name,
	shortcut,
	current,
	onclick,
}: {
	number: number;
	name: string;
	shortcut: readonly string[] | undefined;
	current: boolean;
	onclick: () => void;
} = $props();
</script>

<Tooltip.Root>
	<Tooltip.Trigger
		class="inline-flex h-control min-w-control shrink-0 items-center justify-center rounded-control px-2 font-mono text-2xs text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-[current=true]:bg-pressed aria-[current=true]:text-text"
		aria-label={name}
		aria-current={current}
		{onclick}
	>
		{number}
	</Tooltip.Trigger>
	<Tooltip.Portal>
		<Tooltip.Content
			side="bottom"
			class="z-50 my-1 flex items-center gap-2 rounded-control border border-border bg-overlay px-2 py-1 text-sm text-text shadow-overlay"
		>
			{name}
			{#if shortcut}
				<Kbd keys={shortcut} />
			{/if}
		</Tooltip.Content>
	</Tooltip.Portal>
</Tooltip.Root>
