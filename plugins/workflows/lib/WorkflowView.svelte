<script lang="ts">
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import type { SectionContext } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import EditorHeader from "./EditorHeader.svelte";
import { bindEditorKeys } from "./editor.svelte.ts";
import GraphTab from "./GraphTab.svelte";
import JsonTab from "./JsonTab.svelte";
import KeysBar from "./KeysBar.svelte";
import ProposalBar from "./ProposalBar.svelte";
import RunsTab from "./RunsTab.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";
import WorkflowDetails from "./WorkflowDetails.svelte";

// A workflow's page, its editor (docs/spec/10-workflows.md, The editor):
// the Graph, JSON and Runs tabs over one working copy, saved with Ctrl S.
let {
	section,
	context,
	workflow,
}: {
	section: WorkflowsSection;
	context: SectionContext;
	workflow: WorkflowEntry;
} = $props();
const editor = $derived(section.editorFor(workflow));
$effect(() => editor.sync(workflow));
const runs = $derived(section.runsOf(workflow));
bindEditorKeys(
	untrack(() => context),
	() => editor,
);
</script>

<section class="workflow" aria-label={workflow.name}>
	<EditorHeader
		{editor}
		{workflow}
		runs={runs.length}
		onrun={workflow.project !== null && workflow.errors.length === 0
			? () => workflow.project && section.start(workflow.project)
			: null}
		onkeep={() => section.feed.keepDraft(workflow)}
	/>
	{#if editor.proposal}
		<ProposalBar
			proposal={editor.proposal}
			onkeep={editor.keepProposal}
			ondrop={editor.dropProposal}
		/>
	{/if}
	{#if editor.working === null}
		<WorkflowDetails
			{section}
			{workflow}
			definition={null}
			problems={workflow.errors}
		/>
	{:else if editor.tab === "json"}
		<JsonTab {editor} />
	{:else if editor.tab === "runs"}
		<RunsTab {section} {runs} />
	{:else}
		<GraphTab {editor} {section} {workflow} />
	{/if}
	{#if editor.message}
		<p class="message" class:error={editor.message.error} role="status">
			{editor.message.text}
		</p>
	{/if}
	{#if editor.working && editor.tab === "graph"}
		<KeysBar />
	{/if}
</section>

<style>
.workflow {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.message {
	flex: none;
	margin: 0;
	padding: var(--spacing-1_5) var(--spacing-4);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.message.error {
	color: var(--color-state-error);
}
</style>
