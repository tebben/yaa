<script lang="ts">
import { Icon, type IconSource, Kbd } from "@yaa/ui";
import type { Snippet } from "svelte";

// One answer of the Archive or delete dialog: a card that acts when
// clicked, with its key. The suggested one wears the accent and says so.
let {
	icon,
	title,
	keys,
	tone,
	suggested,
	disabled = false,
	onclick,
	children,
}: {
	icon: IconSource;
	title: string;
	keys: readonly string[];
	// The icon's colour: the accent for keeping, red for deleting.
	tone: "keep" | "delete";
	suggested: boolean;
	disabled?: boolean;
	onclick: () => void;
	children: Snippet;
} = $props();
</script>

<button
	type="button"
	class={[
		"flex cursor-pointer flex-col gap-2 rounded-overlay border p-3.5 text-left outline-focus hover:bg-hover focus-visible:outline-1 disabled:cursor-default disabled:opacity-50",
		suggested
			? "border-accent bg-accent-soft"
			: "border-border-strong bg-surface",
	]}
	{disabled}
	{onclick}
>
	<span class="flex items-center gap-2 text-lg font-semibold">
		<Icon
			{icon}
			class="size-4.5 {tone === "keep" ? "text-accent" : "text-state-error"}"
		/>
		{title}
		{#if suggested}
			<span
				class="rounded-chip bg-overlay px-1.5 text-xs leading-tight font-medium text-accent"
				>Suggested</span
			>
		{/if}
		<span class="ml-auto"><Kbd {keys} /></span>
	</span>
	{@render children()}
</button>
