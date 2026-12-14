<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import Minus from "@lucide/svelte/icons/minus";
import { Checkbox } from "bits-ui";
import Icon from "./Icon.svelte";

// A box to tick, such as one to select a row. `indeterminate` shows a dash,
// for a box over a list of which some are ticked. `label` names it for screen
// readers when no visible label is tied to it.
let {
	checked,
	indeterminate = false,
	label,
	disabled = false,
	onchange,
}: {
	checked: boolean;
	indeterminate?: boolean;
	label: string;
	disabled?: boolean;
	onchange: (checked: boolean) => void;
} = $props();
</script>

<Checkbox.Root
	{checked}
	{indeterminate}
	{disabled}
	aria-label={label}
	onCheckedChange={onchange}
	class="inline-flex size-4 shrink-0 items-center justify-center rounded-chip border border-border-strong bg-raised text-chrome outline-focus focus-visible:outline-1 disabled:opacity-50 data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent"
>
	{#if indeterminate}
		<Icon icon={Minus} class="size-3" />
	{:else if checked}
		<Icon icon={Check} class="size-3" />
	{/if}
</Checkbox.Root>
