<script lang="ts">
import type { CreateField } from "@yaa/contracts/issue-tracker";
import { Menu, Select, TextField } from "@yaa/ui";
import type { NewIssueController } from "./new-issue.svelte.ts";

// One of the tracker's own fields, as a chip in the top row or a control in
// a facts row: a choice, several, a text or a number. One the form cannot
// ask for says so.
let {
	form,
	field,
	chip = false,
}: { form: NewIssueController; field: CreateField; chip?: boolean } = $props();

let open = $state(false);
const value = $derived(form.values[field.id]);
const picked = $derived(
	Array.isArray(value) ? value : value === undefined ? [] : [String(value)],
);
const names = $derived(
	field.options
		.filter(({ id }) => picked.includes(id))
		.map(({ name }) => name)
		.join(", "),
);
const items = $derived(
	field.options.map(({ id, name }) => ({ value: id, label: name })),
);
</script>

{#if field.kind === "choice" && chip}
	<span class="rounded-control border border-border">
		<Menu
			text={names || field.name}
			label={field.name}
			{items}
			value={picked[0] ?? ""}
			{open}
			onopenchange={(next) => (open = next)}
			onselect={(id) => void form.setField(field, id)}
			side="bottom"
		/>
	</span>
{:else if field.kind === "choice"}
	<Select
		label={field.name}
		value={picked[0] ?? ""}
		options={items}
		placeholder="None"
		onchange={(id) => void form.setField(field, id)}
	/>
{:else if field.kind === "choices"}
	<Menu
		text={names || "None"}
		label={field.name}
		{items}
		value=""
		{open}
		onopenchange={(next) => (open = next)}
		onselect={(id) =>
			void form.setField(
				field,
				picked.includes(id)
					? picked.filter((one) => one !== id)
					: [...picked, id],
			)}
		side="bottom"
	/>
{:else if field.kind === "text" || field.kind === "number"}
	<TextField
		type={field.kind}
		aria-label={field.name}
		value={value === undefined ? "" : String(value)}
		onchange={(event) => {
			const text = event.currentTarget.value;
			void form.setField(field, field.kind === "number" ? Number(text) : text);
		}}
	/>
{:else}
	<span class="text-sm text-text-muted">Not settable here</span>
{/if}
