<script lang="ts">
import TooltipButton from "./TooltipButton.svelte";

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

<TooltipButton
	label={name}
	{shortcut}
	side="bottom"
	class="inline-flex h-control min-w-control shrink-0 items-center justify-center rounded-control px-2 text-sm text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-[current=true]:bg-selection aria-[current=true]:font-medium aria-[current=true]:text-text"
	aria-label={name}
	aria-current={current}
	{onclick}
>
	<!-- Number and name share a baseline. -->
	<span class="flex items-baseline gap-1.5">
		<span class="font-mono text-xs tabular-nums">{number}</span>
		{#if named}
			<span class="max-w-field truncate font-medium">{name}</span>
		{/if}
	</span>
</TooltipButton>
