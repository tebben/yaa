<script lang="ts">
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import Canvas from "./Canvas.svelte";
import type { Editor } from "./editor.svelte.ts";
import Outline from "./Outline.svelte";
import StepSettings from "./StepSettings.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";
import WorkflowDetails from "./WorkflowDetails.svelte";

// The Graph tab: the outline, the canvas, and the selected step's settings
// or, with none selected, the workflow's.
let {
	editor,
	section,
	workflow,
}: { editor: Editor; section: WorkflowsSection; workflow: WorkflowEntry } =
	$props();
const definition = $derived(editor.working);
const step = $derived(
	editor.selected === null ? undefined : definition?.steps[editor.selected],
);
</script>

<div class="graph">
	<Outline {editor} />
	<Canvas {editor} />
	<aside class="side">
		{#if definition && step && editor.selected !== null}
			<StepSettings {editor} id={editor.selected} {step} {definition} />
		{:else}
			<WorkflowDetails
				{section}
				{workflow}
				{definition}
				problems={editor.problems.filter(({ step: at }) => at === null)}
			/>
		{/if}
	</aside>
</div>

<style>
.graph {
	display: grid;
	flex: 1;
	grid-template-columns: var(--spacing-workflow-outline) minmax(0, 1fr) var(
			--spacing-workflow-side
		);
	min-height: 0;
}
.side {
	display: flex;
	flex-direction: column;
	min-height: 0;
	border-left: 1px solid var(--color-border);
}
</style>
