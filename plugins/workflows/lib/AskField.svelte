<script lang="ts">
import type { AskView } from "@yaa/contracts/workflow-run";
import { Segmented, Select, TextArea, TextField } from "@yaa/ui";

// One field of an Ask, bound to its value.
let {
	field,
	value = $bindable(),
}: { field: AskView["fields"][number]; value: string } = $props();

const options = $derived(
	(field.options ?? []).map((option) => ({ value: option, label: option })),
);
const yesNo = [
	{ value: "yes", label: "Yes" },
	{ value: "no", label: "No" },
];
</script>

<div class="field">
	<span class="label">{field.label}</span>
	{#if field.type === "longText"}
		<TextArea bind:value aria-label={field.label} />
	{:else if field.type === "choice"}
		<Select
			{value}
			{options}
			label={field.label}
			onchange={(next) => (value = next)}
		/>
	{:else if field.type === "yesNo"}
		<Segmented
			{value}
			options={yesNo}
			label={field.label}
			onchange={(next) => (value = next)}
		/>
	{:else}
		<TextField bind:value aria-label={field.label} />
	{/if}
</div>

<style>
.field {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.label {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
