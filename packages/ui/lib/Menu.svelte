<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import { DropdownMenu } from "bits-ui";
import { arrowLikeKeys } from "./arrow-like-keys.ts";
import Icon from "./Icon.svelte";
import type { IconSource } from "./icon-source.ts";
import MenuList from "./MenuList.svelte";
import type { MenuItem, MenuSection } from "./menu-item.ts";
import { portalTarget } from "./portal-target.ts";

// A button with a menu that opens from it, such as a picker in a toolbar or
// header. With `text`, it shows the chosen value and a chevron; without it, an
// icon button. `open` lets a key open it. J and K, Ctrl N and Ctrl P move like
// the arrows, as in the app's lists. When the menu closes, `restoreFocus` says
// where focus goes, if not back to the button. `more` adds lists below the
// first, each under its heading as a row of choices, which stay in view while
// the first scrolls; `heading` then names the first, whose rows are one line.
// A menu is at most 360px high and scrolls. `look` "button" borders the
// button, for an action in a header, such as Add; "primary" fills it with
// the accent, as the menu half of a split button; "chip" is a filter chip,
// lit while `pressed`, as while it filters; "link" is accent text, as an
// action at the end of a group's heading.
let {
	icon,
	text,
	collapses = false,
	look = "plain",
	pressed = false,
	chevron = true,
	label,
	title,
	items,
	value,
	empty,
	open,
	onopenchange,
	onselect,
	heading,
	more = [],
	restoreFocus,
	side = "top",
	align = "start",
}: {
	icon?: IconSource | undefined;
	// What the button shows: the chosen value. Omit for an icon-only trigger.
	text?: string | undefined;
	// Whether, in a size container narrower than 384px, the button shows its
	// icon alone. Needs an icon, and a title that says the value.
	collapses?: boolean | undefined;
	look?: "plain" | "button" | "primary" | "chip" | "link";
	pressed?: boolean | undefined;
	// Whether a button with text shows the chevron; an action may leave it.
	chevron?: boolean | undefined;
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
	heading?: string | undefined;
	more?: readonly MenuSection[] | undefined;
	restoreFocus?: (() => void) | undefined;
	// Which way the menu opens from its button.
	side?: "top" | "bottom";
	align?: "start" | "end";
} = $props();
let trigger = $state<HTMLElement | null>(null);
</script>

<DropdownMenu.Root {open} onOpenChange={onopenchange}>
	<DropdownMenu.Trigger
		bind:ref={trigger}
		aria-label={label}
		{title}
		class={[
			"inline-flex items-center justify-center outline-focus focus-visible:outline-1",
			look !== "primary" &&
				look !== "link" &&
				"hover:bg-hover hover:text-text data-[state=open]:bg-selection data-[state=open]:text-text",
			look !== "chip" && look !== "link" && "h-control",
			text === undefined
				? "size-control shrink-0"
				: look === "chip" || look === "link"
					? "min-w-0 shrink-0 gap-1"
					: "min-w-0 gap-1 text-sm",
			collapses && "@max-[384px]:shrink-0",
			{
				plain: [
					"rounded-control text-text-muted",
					text !== undefined && "px-1.5",
				],
				button:
					"rounded-control border border-border-strong bg-raised px-2.5 text-text",
				primary: "rounded-control bg-accent text-chrome hover:brightness-110",
				chip: [
					"rounded-control border px-2 py-0.5 text-xs",
					pressed
						? "border-transparent bg-accent-soft text-accent"
						: "border-border-strong text-text-soft",
				],
				link: "rounded-chip text-xs text-accent hover:underline",
			}[look],
		]}
	>
		{#if icon}
			<Icon
				{icon}
				class={text === undefined ? "size-3.5 shrink-0" : "size-3 shrink-0"}
			/>
		{/if}
		{#if text !== undefined}
			<span class={["truncate", collapses && "@max-[384px]:hidden"]}
				>{text}</span
			>
			{#if chevron}
				<Icon
					icon={ChevronDown}
					class={collapses
						? "size-3 shrink-0 opacity-65 @max-[384px]:hidden"
						: "size-3 shrink-0 opacity-65"}
				/>
			{/if}
		{/if}
	</DropdownMenu.Trigger>
	<DropdownMenu.Portal to={portalTarget(trigger)}>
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
			class="z-50 flex max-h-[min(calc(var(--spacing-row)*15),var(--bits-dropdown-menu-content-available-height))] w-max max-w-(--spacing-key-menu) min-w-(--spacing-field) flex-col overflow-y-auto rounded-overlay border border-border-strong bg-overlay p-1 text-sm shadow-overlay outline-none"
		>
			{#if items.length > 0}
				<!-- Scrolls by itself, so the lists below stay in view. -->
				<div class="min-h-0 overflow-y-auto">
					<MenuList
						{items}
						{value}
						{onselect}
						{heading}
						layout={more.length > 0 ? "dense" : "full"}
					/>
				</div>
			{:else if empty}
				<p class="px-2 py-1.5 text-text-muted">{empty}</p>
			{/if}
			{#each more as section (section.heading)}
				<div class="shrink-0 border-t border-border-strong pt-1">
					<MenuList {...section} layout={section.layout ?? "chips"} />
				</div>
			{/each}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>
