<script lang="ts">
import { LayoutGrid, Play, Redo2, Save, Sparkles, Undo2 } from "@lucide/svelte";
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import { Button, IconButton, Segmented } from "@yaa/ui";
import type { Editor, EditorCommand } from "./editor.svelte.ts";

// The editor's header: the workflow's name and file, whether it has unsaved
// changes, the tabs, and its actions.
let {
	editor,
	workflow,
	runs,
	onrun,
	onkeep,
}: {
	editor: Editor;
	workflow: WorkflowEntry;
	runs: number;
	onrun: (() => void) | null;
	onkeep: () => void;
} = $props();
const run = (command: EditorCommand) => () => editor.commands[command]();
</script>

<header class="head">
	<h1 class="title">{workflow.name}</h1>
	{#if editor.dirty}
		<span class="unsaved">Unsaved</span>
	{/if}
	<span class="file">{workflow.file}</span>
	{#if editor.working}
		<Segmented
			label="View"
			value={editor.tab}
			options={[
				{ value: "graph", label: "Graph" },
				{ value: "json", label: "JSON" },
				{ value: "runs", label: `Runs · ${runs}` },
			]}
			onchange={editor.setTab}
		/>
	{/if}
	<span class="actions">
		{#if editor.working}
			<IconButton
				icon={Undo2}
				label="Undo"
				shortcut={["Ctrl", "Z"]}
				disabled={!editor.canUndo}
				onclick={run("workflows.editor.undo")}
			/>
			<IconButton
				icon={Redo2}
				label="Redo"
				shortcut={["Ctrl", "Shift", "Z"]}
				disabled={!editor.canRedo}
				onclick={run("workflows.editor.redo")}
			/>
			<IconButton
				icon={LayoutGrid}
				label="Lay out every step again"
				onclick={editor.tidy}
			/>
			<IconButton
				icon={Sparkles}
				label="Describe a change"
				shortcut={["Ctrl", "G"]}
				spinning={editor.busy === "generate"}
				onclick={run("workflows.editor.generate")}
			/>
			<IconButton
				icon={Save}
				label="Save"
				shortcut={["Ctrl", "S"]}
				disabled={!editor.dirty}
				onclick={run("workflows.editor.save")}
			/>
		{/if}
		{#if workflow.draft}
			<Button onclick={onkeep}>Keep draft</Button>
		{/if}
		{#if onrun}
			<IconButton icon={Play} label="Run" onclick={onrun} />
		{/if}
	</span>
</header>

<style>
.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2) 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	white-space: nowrap;
}
.file {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.unsaved {
	color: var(--color-state-attention);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.actions {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}
</style>
