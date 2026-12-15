<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import ChevronsUpDown from "@lucide/svelte/icons/chevrons-up-down";
import { Select } from "bits-ui";
import { arrowLikeKeys } from "./arrow-like-keys.ts";
import Icon from "./Icon.svelte";
import { type Option, optionRuns, optionText } from "./option.ts";
import { portalTarget } from "./portal-target.ts";

// A choice from a list that opens under it; grouped options under their
// group's name.
let {
	value,
	options,
	label,
	placeholder,
	disabled = false,
	onchange,
}: {
	value: string;
	options: readonly Option[];
	label: string;
	// Shown while the value is none of the options.
	placeholder?: string | undefined;
	disabled?: boolean;
	onchange: (value: string) => void;
} = $props();

const selected = $derived(options.find((option) => option.value === value));
const runs = $derived(optionRuns(options));
let trigger = $state<HTMLElement | null>(null);
</script>

{#snippet item(option: Option)}
	<Select.Item
		value={option.value}
		label={optionText(option)}
		class="flex h-row cursor-pointer items-center justify-between gap-2 rounded-chip px-2 text-text-soft outline-none data-highlighted:bg-selection data-highlighted:text-text"
	>
		{#snippet children({ selected })}
			<span class="truncate">{option.label}</span>
			{#if selected}
				<Icon icon={Check} class="size-3.5 text-accent" />
			{/if}
		{/snippet}
	</Select.Item>
{/snippet}

<Select.Root
	type="single"
	{value}
	{disabled}
	items={[...options]}
	onValueChange={onchange}
>
	<Select.Trigger
		bind:ref={trigger}
		aria-label={label}
		class="inline-flex h-control w-full max-w-field items-center justify-between gap-2 rounded-control border border-border-strong bg-raised px-2 text-text outline-focus hover:bg-hover focus-visible:outline-1 disabled:opacity-50"
	>
		<span class={["truncate", !selected && placeholder && "text-text-muted"]}
			>{selected === undefined
				? (placeholder ?? value)
				: optionText(selected)}</span
		>
		<Icon icon={ChevronsUpDown} class="size-3.5 text-text-muted" />
	</Select.Trigger>
	<Select.Portal to={portalTarget(trigger)}>
		<Select.Content
			sideOffset={4}
			onkeydown={arrowLikeKeys}
			class="z-50 max-h-(--bits-select-content-available-height) w-max max-w-(--spacing-key-menu) min-w-(--bits-select-anchor-width) overflow-y-auto rounded-control border border-border-strong bg-overlay p-1 shadow-overlay"
		>
			<Select.Viewport>
				{#each runs as run, index (index)}
					{#if run.group === undefined}
						{#each run.options as option (option.value)}
							{@render item(option)}
						{/each}
					{:else}
						<Select.Group>
							<Select.GroupHeading
								class="truncate px-2 pt-2 pb-1 text-2xs font-semibold tracking-wider text-text-muted uppercase"
								>{run.group}</Select.GroupHeading
							>
							{#each run.options as option (option.value)}
								{@render item(option)}
							{/each}
						</Select.Group>
					{/if}
				{/each}
			</Select.Viewport>
		</Select.Content>
	</Select.Portal>
</Select.Root>
