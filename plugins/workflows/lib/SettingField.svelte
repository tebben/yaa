<script lang="ts">
import { NumberField, Select, Switch, TextField } from "@yaa/ui";
import { parseJsonSetting, type SettingsField } from "../step-fields.ts";

// One setting of a step, in the control its type takes. A value that does
// not fit is not applied; the field says why.
let {
	field,
	value,
	onchange,
}: {
	field: SettingsField;
	value: unknown;
	// Applies the value, or says why it cannot be.
	onchange: (value: unknown) => string | null;
} = $props();
let problem = $state<string | null>(null);
const id = $derived(`setting-${field.key}`);
const text = (one: unknown) =>
	one === undefined
		? ""
		: typeof one === "string"
			? one
			: JSON.stringify(one, null, 2);
const apply = (next: unknown) => {
	problem = onchange(next);
};
const applyJson = (typed: string) => {
	const parsed = parseJsonSetting(typed);
	problem = "problem" in parsed ? parsed.problem : onchange(parsed.value);
};
</script>

<div class="field">
	<label class="label" for={id}>
		{field.key}{#if field.optional}
			<span class="optional"> optional</span>
		{/if}
	</label>
	{#if field.kind === "text" && field.long}
		<textarea
			{id}
			class="area"
			rows="4"
			value={text(value)}
			onchange={(event) => apply(event.currentTarget.value)}
		></textarea>
	{:else if field.kind === "text" || field.kind === "name"}
		<TextField
			{id}
			value={text(value)}
			list={field.kind === "name" ? `${id}-names` : undefined}
			onchange={(event) => apply(event.currentTarget.value)}
		/>
		{#if field.kind === "name"}
			<datalist id="{id}-names">
				{#each field.options as option (option)}
					<option value={option}></option>
				{/each}
			</datalist>
		{/if}
	{:else if field.kind === "number"}
		<NumberField
			label={field.key}
			value={typeof value === "number" ? value : 0}
			min={0}
			max={100_000}
			step={1}
			onchange={apply}
		/>
	{:else if field.kind === "boolean"}
		<Switch label={field.key} checked={value === true} onchange={apply} />
	{:else if field.kind === "choice"}
		<Select
			label={field.key}
			value={typeof value === "string" ? value : ""}
			options={field.options.map((option) => ({
				value: option,
				label: option,
			}))}
			onchange={apply}
		/>
	{:else}
		<textarea
			{id}
			class="area mono"
			rows="5"
			value={text(value)}
			onchange={(event) => applyJson(event.currentTarget.value)}
		></textarea>
	{/if}
	{#if problem}
		<p class="problem">{problem}</p>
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
	font-family: var(--font-mono);
}
.optional {
	margin-left: var(--spacing-1);
	font-family: var(--font-sans);
}
.area {
	box-sizing: border-box;
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	font: inherit;
	font-size: var(--text-sm);
	resize: vertical;
}
.area:focus-visible {
	outline: 1px solid var(--color-focus);
}
.mono {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.problem {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
