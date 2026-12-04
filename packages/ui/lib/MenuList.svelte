<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import { DropdownMenu } from "bits-ui";
import Icon from "./Icon.svelte";
import type { MenuItem } from "./menu-item.ts";

// One list of a menu: choices of which one is checked. `full` rows have the
// description under the label; `dense` rows are one line, and `chips` are the
// labels side by side, both with the description in the tooltip.
let {
	items,
	value,
	onselect,
	layout = "full",
	heading,
	focused = false,
}: {
	items: readonly MenuItem[];
	value: string;
	onselect: (value: string) => void;
	layout?: "full" | "dense" | "chips";
	heading?: string | undefined;
	// Whether focus goes to the checked choice when the list appears.
	focused?: boolean | undefined;
} = $props();

const chips = $derived(layout === "chips");

// A frame later, after the menu has taken focus itself.
const focusChecked = (list: HTMLElement) => {
	const frame = requestAnimationFrame(() => {
		list.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
	});
	return () => cancelAnimationFrame(frame);
};
</script>

<div {@attach focused ? focusChecked : undefined}>
	<DropdownMenu.RadioGroup
		{value}
		onValueChange={onselect}
		aria-label={heading}
		class={chips ? "flex flex-wrap gap-0.5 px-1 pb-0.5" : undefined}
	>
		{#if heading !== undefined}
			<p
				class={[
					"px-2 pt-1 pb-0.5 text-2xs text-text-muted",
					chips && "w-full px-1",
				]}
				aria-hidden="true"
			>
				{heading}
			</p>
		{/if}
		{#each items as item (item.value)}
			<DropdownMenu.RadioItem
				value={item.value}
				title={layout === "full" ? undefined : item.description}
				class={[
					"flex cursor-pointer items-center rounded-control text-text-soft outline-none data-highlighted:bg-selection data-highlighted:text-text",
					chips
						? "px-2 py-0.5 data-[state=checked]:bg-pressed data-[state=checked]:text-accent"
						: "gap-2 px-2",
					layout === "full" && "py-1.5",
					layout === "dense" && "py-0.5",
				]}
			>
				{#snippet children({ checked })}
					{#if chips}
						{item.label}
					{:else}
						<span class="flex size-3.5 shrink-0 text-accent">
							{#if checked}
								<Icon icon={Check} class="size-3.5" />
							{/if}
						</span>
						{#if item.icon}
							<Icon icon={item.icon} class="size-3.5 shrink-0" />
						{/if}
						<span class="flex min-w-0 flex-1 flex-col">
							<span class="truncate text-text">{item.label}</span>
							{#if item.description && layout === "full"}
								<span class="truncate text-2xs text-text-muted"
									>{item.description}</span
								>
							{/if}
						</span>
						{#if item.detail}
							<span class="shrink-0 font-mono text-3xs text-text-muted"
								>{item.detail}</span
							>
						{/if}
					{/if}
				{/snippet}
			</DropdownMenu.RadioItem>
		{/each}
	</DropdownMenu.RadioGroup>
</div>
