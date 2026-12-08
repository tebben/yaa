<script lang="ts">
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import TooltipButton from "./TooltipButton.svelte";

// A section button in the persistent left rail: a square icon button whose
// active state gets a quiet selection tint and whose tooltip opens right. A
// badge shows a count in its corner, filled with the class it is given.
let {
	icon,
	label,
	shortcut,
	current = false,
	badge,
	onclick,
}: {
	icon: IconSource;
	label: string;
	shortcut?: readonly string[] | undefined;
	current?: boolean;
	badge?: { count: number; fill: string } | undefined;
	onclick: () => void;
} = $props();
</script>

<TooltipButton
	{label}
	{shortcut}
	side="right"
	class="relative inline-flex size-rail-button shrink-0 items-center justify-center rounded-control text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-[current=page]:bg-selection aria-[current=page]:text-text"
	aria-label={label}
	aria-current={current ? "page" : undefined}
	{onclick}
>
	<Icon {icon} class="size-4" />
	{#if badge}
		<span
			class={[
				"absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-2xs leading-none font-semibold text-chrome tabular-nums",
				badge.fill,
			]}
			aria-hidden="true"
			>{badge.count}</span
		>
	{/if}
</TooltipButton>
