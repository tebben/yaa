<script lang="ts">
import { Select } from "@yaa/ui";
import { onMount } from "svelte";
import type { ModelsController } from "./models.svelte.ts";

// A model to use, picked from what the connected agents and the model
// servers offer. They are checked when it shows, which takes seconds.
let {
	models,
	value,
	label,
	placeholder,
	disabled,
	onchange,
}: {
	models: ModelsController;
	value: unknown;
	label: string;
	placeholder?: string;
	disabled: boolean;
	onchange: (value: unknown) => void;
} = $props();

onMount(() => models.checkAll());

const picks = $derived(models.options(value));
const empty = $derived(picks.value === "");
</script>

<div class="flex items-center gap-2">
	{#if models.checking}
		<span class="text-sm text-text-muted">Checking models…</span>
	{:else if picks.options.length === 0}
		<span class="text-sm text-text-muted">No model</span>
	{/if}
	<div class="w-field">
		<Select
			value={picks.value}
			options={picks.options}
			placeholder={empty ? (placeholder ?? "Pick a model") : undefined}
			{label}
			disabled={disabled || picks.options.length === 0}
			onchange={(picked) => onchange(picks.choose(picked) ?? null)}
		/>
	</div>
</div>
