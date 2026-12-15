<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon, type IconSource } from "@yaa/ui";
import type { Snippet } from "svelte";
import type { StateLook } from "../doctor/index.ts";
import type { Fact } from "./row-fact.ts";

// One agent or model server on the Agents page: a row of one height
// whatever is known yet, with its facts in mono, one action and its state;
// Enter or a click opens its details under it, inside the same tint
// (docs/design/ui.md, Settings screen).
let {
	icon,
	title,
	facts,
	look,
	open,
	selected,
	dim = false,
	ontoggle,
	onselect,
	action,
	details,
}: {
	icon: IconSource;
	title: string;
	// After the name; a version or an address in mono.
	facts: readonly Fact[];
	look: StateLook;
	open: boolean;
	selected: boolean;
	// What is shown is from the check before the one running.
	dim?: boolean;
	ontoggle: () => void;
	onselect: () => void;
	action?: Snippet;
	details: Snippet;
} = $props();
</script>

<fieldset
	class={["yaa-row flex min-w-0 flex-col", selected && "yaa-row-selected"]}
	aria-label={title}
	onfocusin={onselect}
	onpointerdown={onselect}
>
	<div class="flex h-card-row items-center gap-3 px-3">
		<button
			type="button"
			class="flex min-w-0 flex-1 items-center gap-3 self-stretch text-left outline-none"
			aria-expanded={open}
			onclick={ontoggle}
		>
			<Icon {icon} class="size-4 shrink-0 text-text-soft" />
			<span class="w-status-name shrink-0 truncate text-text">{title}</span>
			<span
				class={[
					"min-w-0 flex-1 truncate text-sm text-text-muted",
					dim && "opacity-60",
				]}
			>
				{#each facts as fact, index (index)}
					{#if index > 0}
						{" · "}
					{/if}
					<span class={[fact.mono === true && "font-mono text-xs"]}
						>{fact.text}</span
					>
				{/each}
			</span>
		</button>
		<span class="flex shrink-0 items-center justify-end gap-2 empty:hidden">
			{@render action?.()}
		</span>
		<span
			class={[
				"flex w-status-state shrink-0 items-center gap-1.5 text-sm",
				look.tone,
			]}
			role="status"
		>
			<Icon
				icon={look.icon}
				spin={look.spin ?? false}
				class="size-3.5 shrink-0"
			/>
			{look.label}
		</span>
		<Icon
			icon={open ? ChevronDown : ChevronRight}
			class="size-3.5 shrink-0 text-text-muted"
		/>
	</div>
	{#if open}
		<div class="details flex flex-col gap-2 text-sm">
			{@render details()}
		</div>
	{/if}
</fieldset>

<style>
/* Set in to the name, past the icon. */
.details {
	padding: 0 var(--spacing-3) var(--spacing-3)
		calc(var(--spacing-3) * 2 + var(--spacing-4));
}
</style>
