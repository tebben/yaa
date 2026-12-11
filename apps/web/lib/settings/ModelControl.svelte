<script lang="ts">
import { Select } from "@yaa/ui";
import { onMount } from "svelte";
import type { AgentsController } from "./agents.svelte.ts";
import { modelOptions } from "./model-options.ts";

// An agent's model to use, picked from what the connected agents offer. The
// agents are checked when it shows, which takes seconds.
let {
	agents,
	value,
	label,
	placeholder,
	disabled,
	onchange,
}: {
	agents: AgentsController;
	value: unknown;
	label: string;
	placeholder?: string;
	disabled: boolean;
	onchange: (value: unknown) => void;
} = $props();

onMount(() => agents.checkAll());

const picks = $derived(
	modelOptions(
		agents.listed.map(({ id, title }) => ({
			id,
			title,
			report: agents.report(id),
		})),
		value,
	),
);
const checking = $derived(agents.listed.some(({ id }) => agents.checking(id)));
const empty = $derived(picks.value === "");
</script>

<div class="flex items-center gap-2">
	{#if checking}
		<span class="text-sm text-text-muted">Checking agents…</span>
	{:else if picks.options.length === 0}
		<span class="text-sm text-text-muted">No agent is connected</span>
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
