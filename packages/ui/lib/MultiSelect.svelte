<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import X from "@lucide/svelte/icons/x";
import { Combobox } from "bits-ui";
import { tick } from "svelte";
import Icon from "./Icon.svelte";
import type { Option } from "./option.ts";
import { filterOptions } from "./option-filter.ts";
import { portalTarget } from "./portal-target.ts";

// Several choices from a list the user filters by typing: the chosen ones
// show as chips before the text, each with its value in mono and a button
// that removes it. Backspace in the empty text removes the last.
let {
	value,
	options,
	label,
	placeholder,
	empty = "No matches",
	onchange,
}: {
	value: readonly string[];
	options: readonly Option[];
	label: string;
	placeholder?: string | undefined;
	// Shown when no option matches the text.
	empty?: string | undefined;
	onchange: (value: string[]) => void;
} = $props();

let text = $state("");
let open = $state(false);
let anchor = $state<HTMLElement | null>(null);
let input = $state<HTMLElement | null>(null);
let list = $state<HTMLElement | null>(null);
const labelOf = (chosen: string) =>
	options.find((option) => option.value === chosen)?.label;
const shown = $derived(filterOptions(options, text));
const remove = (chosen: string) =>
	onchange(value.filter((entry) => entry !== chosen));
const keydown = (event: KeyboardEvent) => {
	if (event.key !== "Backspace" || text !== "" || value.length === 0) return;
	const last = value.at(-1);
	if (last !== undefined) remove(last);
};
</script>

<Combobox.Root
	type="multiple"
	value={[...value]}
	items={[...options]}
	bind:open
	inputValue={text}
	onValueChange={(chosen) => {
		onchange(chosen);
		text = "";
		// The combobox writes the chosen label into the text after this;
		// several choices leave the text for the next search.
		void tick().then(() => {
			if (input instanceof HTMLInputElement) input.value = "";
		});
	}}
>
	<div
		bind:this={anchor}
		class="flex min-h-control w-full max-w-field flex-wrap items-center gap-1 rounded-control border border-border-strong bg-raised px-1 py-0.5 focus-within:outline-1 focus-within:outline-focus"
	>
		{#each value as chosen (chosen)}
			<span
				class="inline-flex items-center gap-1 rounded-chip bg-pressed py-0.5 pr-0.5 pl-1.5 text-sm text-text"
			>
				<span class="font-mono text-xs text-accent">{chosen}</span>
				{labelOf(chosen) ?? ""}
				<button
					type="button"
					aria-label={`Remove ${labelOf(chosen) ?? chosen}`}
					class="flex rounded-chip text-text-muted outline-focus hover:text-text focus-visible:outline-1"
					onclick={() => remove(chosen)}
				>
					<Icon icon={X} class="size-3" />
				</button>
			</span>
		{/each}
		<Combobox.Input
			bind:ref={input}
			aria-label={label}
			{placeholder}
			class="h-row min-w-short-field flex-1 bg-transparent px-1 text-text outline-none placeholder:text-text-muted"
			oninput={(event) => {
				text = event.currentTarget.value;
				open = true;
			}}
			onfocus={() => (open = true)}
			onblur={(event) => {
				const to = event.relatedTarget;
				if (!(to instanceof Node && list?.contains(to))) open = false;
			}}
			onkeydown={keydown}
		/>
	</div>
	<Combobox.Portal to={portalTarget(anchor)}>
		<Combobox.Content
			bind:ref={list}
			sideOffset={4}
			customAnchor={anchor}
			class="z-50 max-h-(--bits-combobox-content-available-height) w-(--bits-combobox-anchor-width) overflow-y-auto rounded-control border border-border-strong bg-overlay p-1 shadow-overlay"
		>
			{#each shown as option (option.value)}
				<Combobox.Item
					value={option.value}
					label={option.label}
					class="flex h-row cursor-pointer items-center gap-2 rounded-chip px-2 text-text-soft outline-none data-highlighted:bg-selection data-highlighted:text-text"
				>
					{#snippet children({ selected })}
						<span class="shrink-0 font-mono text-xs text-text-muted"
							>{option.value}</span
						>
						<span class="flex-1 truncate">{option.label}</span>
						{#if selected}
							<Icon icon={Check} class="size-3.5 text-accent" />
						{/if}
					{/snippet}
				</Combobox.Item>
			{:else}
				<p class="px-2 py-1 text-sm text-text-muted">{empty}</p>
			{/each}
		</Combobox.Content>
	</Combobox.Portal>
</Combobox.Root>
