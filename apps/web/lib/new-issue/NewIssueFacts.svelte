<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import { Fact, Facts, LabelChip, Menu, Select } from "@yaa/ui";
import NewIssueField from "./NewIssueField.svelte";
import type { NewIssueController } from "./new-issue.svelte.ts";

// Under the body: the labels and assignee, then the tracker's own rows, each
// marked when it came back from the project's last issue.
let { form }: { form: NewIssueController } = $props();

let adding = $state(false);
const meta = $derived(
	form.tracker.kind === "found" ? form.tracker.meta : undefined,
);
const rows = $derived(
	(meta?.fields ?? []).filter(({ placement }) => placement === "row"),
);
const people = $derived([
	{ value: "", label: "Nobody" },
	...(meta?.assignees ?? []).map(({ id, name }) => ({
		value: id,
		label: name,
	})),
]);
</script>

{#snippet asLastTime(key: string)}
	{#if form.asLastTime(key)}
		<span class="text-text-muted">· as last time</span>
	{/if}
{/snippet}

{#if meta}
	<Facts>
		<Fact label="Labels">
			{#each form.labels as label (label)}
				<LabelChip name={label} onremove={() => form.toggleLabel(label)} />
			{/each}
			<Menu
				icon={Plus}
				label="Add a label"
				items={meta.labels
					.filter((label) => !form.labels.includes(label))
					.map((label) => ({ value: label, label }))}
				value=""
				empty="No more labels"
				open={adding}
				onopenchange={(open) => (adding = open)}
				onselect={(label) => form.toggleLabel(label)}
				side="bottom"
			/>
			{@render asLastTime("labels")}
		</Fact>
		<Fact label="Assignee">
			<Select
				label="Assignee"
				value={form.assignee ?? ""}
				options={people}
				onchange={(id) => (form.assignee = id === "" ? null : id)}
			/>
			{@render asLastTime("assignee")}
		</Fact>
		{#each rows as field (field.id)}
			<Fact label={field.required ? `${field.name} *` : field.name}>
				<NewIssueField {form} {field} />
				{@render asLastTime(field.id)}
			</Fact>
		{/each}
	</Facts>
{/if}
