<script lang="ts">
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import TooltipButton from "./TooltipButton.svelte";

// A section button in the persistent left rail: a square icon button whose
// active state gets a quiet selection tint and whose tooltip opens right.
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

<TooltipButton
	{label}
	{shortcut}
	side="right"
	class="inline-flex size-rail-button shrink-0 items-center justify-center rounded-control text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-[current=page]:bg-selection aria-[current=page]:text-text"
	aria-label={label}
	aria-current={current ? "page" : undefined}
	{onclick}
>
	<Icon {icon} class="size-4" />
</TooltipButton>
