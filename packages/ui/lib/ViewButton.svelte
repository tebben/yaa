<script lang="ts">
import { Tooltip } from "bits-ui";
import Kbd from "./Kbd.svelte";

// A view in the header: its number, with its name beside it when `named`,
// else in a tooltip and to screen readers (docs/design/ui.md).
let {
	number,
	name,
	named,
	shortcut,
	current,
	onclick,
}: {
	number: number;
	name: string;
	named: boolean;
	shortcut: readonly string[] | undefined;
	current: boolean;
	onclick: () => void;
} = $props();
</script>

<Tooltip.Root>
	<Tooltip.Trigger
		class="inline-flex h-control min-w-control shrink-0 items-center justify-center rounded-control px-2 text-sm text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-[current=true]:bg-pressed aria-[current=true]:text-text"
		aria-label={name}
		aria-current={current}
		{onclick}
	>
		<!-- Number and name share a baseline. -->
		<span class="flex items-baseline gap-1.5">
			<span class="font-mono text-2xs">{number}</span>
			{#if named}
				<span class="max-w-field truncate font-medium">{name}</span>
			{/if}
		</span>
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
