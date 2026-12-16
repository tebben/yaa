<script lang="ts">
import { Button } from "bits-ui";
import type { Snippet } from "svelte";

// A submit button needs no onclick: its form handles the submit. A `primary`
// button is the one action a view is for, in the accent colour. A `ghost`
// button is only its text until hovered, for one among many, such as a
// picker in a toolbar. A `danger` one is a primary action that cannot be
// undone, such as one that deletes. `title` says on hover what the text does not. A
// `small` one sits in a row or a card, beside the text it acts on.
let {
	children,
	onclick,
	type = "button",
	disabled = false,
	variant = "default",
	size = "normal",
	title,
}: {
	children: Snippet;
	onclick?: () => void;
	type?: "button" | "submit";
	disabled?: boolean;
	variant?: "default" | "primary" | "ghost" | "danger";
	size?: "normal" | "small";
	title?: string | undefined;
} = $props();

const looks = {
	default:
		"border-border-strong/80 bg-raised px-2.5 text-text hover:border-border-strong hover:bg-selection disabled:hover:border-border-strong/80 disabled:hover:bg-raised",
	primary:
		"border-transparent bg-accent px-2.5 font-medium text-chrome hover:brightness-110 disabled:border-border disabled:bg-raised disabled:hover:brightness-100",
	danger:
		"border-transparent bg-state-error px-2.5 font-medium text-chrome hover:brightness-110 disabled:border-border disabled:bg-raised disabled:hover:brightness-100",
	ghost:
		"border-transparent px-1.5 text-text-soft hover:bg-hover hover:text-text disabled:hover:bg-transparent",
} as const;
</script>

<Button.Root
	class={[
		"inline-flex items-center justify-center gap-1.5 rounded-control border outline-focus focus-visible:outline-1 disabled:text-text-muted",
		size === "small" ? "h-row text-xs" : "h-control text-sm",
		looks[variant],
	]}
	{type}
	{onclick}
	{disabled}
	{title}
>
	{@render children()}
</Button.Root>
