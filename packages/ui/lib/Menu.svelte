<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import { DropdownMenu } from "bits-ui";
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import type { MenuItem } from "./menu-item.ts";
import { arrowLikeKeys } from "./menu-keys.ts";

// A button with a menu that opens from it, such as a picker in a toolbar or
// header. With `text`, it shows the chosen value and a chevron; without it, an
// icon button. `open` lets a key open it. J and K, Ctrl N and Ctrl P move like
// the arrows, as in the app's lists. When the menu closes, `restoreFocus` says
// where focus goes, if not back to the button.
let {
	icon,
	text,
	label,
	title,
	items,
	value,
	empty,
	open,
	onopenchange,
	onselect,
	restoreFocus,
	side = "top",
	align = "start",
}: {
	icon?: IconSource | undefined;
	// What the button shows: the chosen value. Omit for an icon-only trigger.
	text?: string | undefined;
	// Names the button and the menu.
	label: string;
	title?: string | undefined;
	items: readonly MenuItem[];
	value: string;
	// Shown when the list has no items.
	empty?: string | undefined;
	open: boolean;
	onopenchange: (open: boolean) => void;
	onselect: (value: string) => void;
	restoreFocus?: (() => void) | undefined;
	// Which way the menu opens from its button.
	side?: "top" | "bottom";
	align?: "start" | "end";
} = $props();
</script>

<DropdownMenu.Root {open} onOpenChange={onopenchange}>
	<DropdownMenu.Trigger
		aria-label={label}
		{title}
		class={[
			"inline-flex h-control shrink-0 items-center justify-center rounded-control text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:outline-1 data-[state=open]:bg-selection data-[state=open]:text-text",
			text === undefined ? "size-control" : "min-w-0 gap-1 px-1.5 text-2xs",
		]}
	>
		{#if icon}
			<Icon
				{icon}
				class={text === undefined ? "size-3.5 shrink-0" : "size-3 shrink-0"}
			/>
		{/if}
		{#if text !== undefined}
			<span class="truncate">{text}</span>
			<Icon icon={ChevronDown} class="size-3 shrink-0 opacity-65" />
		{/if}
	</DropdownMenu.Trigger>
	<DropdownMenu.Portal>
		<DropdownMenu.Content
			{side}
			{align}
			sideOffset={6}
			aria-label={label}
			onkeydown={arrowLikeKeys}
			onCloseAutoFocus={(event) => {
				if (restoreFocus === undefined) return;
				event.preventDefault();
				restoreFocus();
			}}
			class="z-50 max-h-(--bits-dropdown-menu-content-available-height) w-max max-w-(--spacing-key-menu) min-w-(--spacing-field) overflow-y-auto rounded-overlay border border-border-strong bg-overlay p-1 text-sm shadow-overlay outline-none"
		>
			{#if items.length > 0}
				<DropdownMenu.RadioGroup {value} onValueChange={onselect}>
					{#each items as item (item.value)}
						<DropdownMenu.RadioItem
							value={item.value}
							class="flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-text-soft outline-none data-highlighted:bg-selection data-highlighted:text-text"
						>
							{#snippet children({ checked })}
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
									{#if item.description}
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
							{/snippet}
						</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
			{:else if empty}
				<p class="px-2 py-1.5 text-text-muted">{empty}</p>
			{/if}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>
