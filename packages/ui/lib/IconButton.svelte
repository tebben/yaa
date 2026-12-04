<script lang="ts">
import type { HTMLButtonAttributes } from "svelte/elements";
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import TooltipButton from "./TooltipButton.svelte";

// The label names the action for the tooltip and screen readers; the
// shortcut, when the action has one, is shown beside it. A toggle passes
// `pressed`, shown by a bright icon on a quiet tint. `large` draws a larger
// icon in the same button, for the header; `row` makes the button fit in a
// list's row. `tooltipSide` puts the tooltip
// where it covers nothing it should not, such as below a button in the
// header. `spinning` turns the icon while the action is under way. Pointer and
// focus handlers reach the button.
let {
	icon,
	label,
	shortcut,
	pressed,
	disabled = false,
	spinning = false,
	size = "default",
	tooltipSide = "top",
	onclick,
	...events
}: {
	icon: IconSource;
	label: string;
	shortcut?: readonly string[] | undefined;
	pressed?: boolean;
	disabled?: boolean;
	spinning?: boolean;
	size?: "default" | "large" | "row";
	tooltipSide?: "top" | "right" | "bottom" | "left";
	onclick: () => void;
} & Pick<
	HTMLButtonAttributes,
	"onpointerenter" | "onpointerleave" | "onfocus" | "onblur"
> = $props();
</script>

<TooltipButton
	{label}
	{shortcut}
	side={tooltipSide}
	class={[
		"inline-flex shrink-0 items-center justify-center rounded-control text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:bg-hover focus-visible:text-text focus-visible:outline-1 aria-pressed:bg-pressed aria-pressed:text-text aria-pressed:hover:bg-hover",
		size === "row" ? "size-row" : "size-control",
	]}
	aria-label={label}
	aria-pressed={pressed}
	{disabled}
	{onclick}
	{...events}
>
	<Icon
		{icon}
		class={`${size === "large" ? "size-4" : "size-3.5"} ${spinning ? "animate-spin" : ""}`}
	/>
</TooltipButton>
