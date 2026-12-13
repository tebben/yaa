<script lang="ts">
import { Select } from "@yaa/ui";
import {
	AGE_OPTIONS,
	optionValue,
	type RunQuery,
	runWorkflows,
	STATE_OPTIONS,
	TRIGGER_OPTIONS,
} from "../runs.ts";
import type { WorkflowsSection } from "./section.svelte.ts";

// The Runs list's history filters: state, workflow, project, what started
// the run, and how far back.
let { section }: { section: WorkflowsSection } = $props();

const workflows = $derived([
	{ value: "", label: "Any workflow" },
	...runWorkflows(section.feed.runs),
]);
const projects = $derived([
	{ value: "", label: "Any project" },
	...section.projects.map(({ id, name }) => ({ value: id, label: name })),
]);
const set = (next: Partial<RunQuery>) => section.setQuery(next);
</script>

<div class="filters">
	<Select
		value={section.query.filter}
		options={STATE_OPTIONS}
		label="State"
		onchange={(value) =>
			set({ filter: optionValue(STATE_OPTIONS, value) ?? "all" })}
	/>
	<Select
		value={section.query.workflow}
		options={workflows}
		label="Workflow"
		onchange={(workflow) => set({ workflow })}
	/>
	<Select
		value={section.query.project}
		options={projects}
		label="Project"
		onchange={(project) => set({ project })}
	/>
	<Select
		value={section.query.trigger}
		options={TRIGGER_OPTIONS}
		label="Started by"
		onchange={(value) =>
			set({ trigger: optionValue(TRIGGER_OPTIONS, value) ?? "" })}
	/>
	<Select
		value={String(section.query.days)}
		options={AGE_OPTIONS}
		label="Since"
		onchange={(value) => set({ days: Number(value) })}
	/>
</div>

<style>
.filters {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--spacing-1_5);
	padding: var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
}
</style>
