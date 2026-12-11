<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import AnnotationComposer from "./AnnotationComposer.svelte";
import ArtifactPane from "./ArtifactPane.svelte";
import EditorNotice from "./EditorNotice.svelte";
import EditorTabs from "./EditorTabs.svelte";
import { createEditorPanel } from "./editor-panel.svelte.ts";
import ImagePane from "./ImagePane.svelte";
import MarkdownPane from "./MarkdownPane.svelte";
import MergePane from "./MergePane.svelte";
import SplitPane from "./SplitPane.svelte";

let { panel }: PanelProps = $props();
// A panel keeps its context for as long as it is open.
const context = untrack(() => panel);
const editor = createEditorPanel(context);

const unreadable = {
	binary: "This file is not UTF-8 text.",
	tooLarge: "This file is too large to open.",
	missing: "This file no longer exists.",
} as const;
const reason = $derived(editor.active?.document?.unreadable);
const hasText = $derived(editor.active?.document?.text !== undefined);
const kind = $derived(editor.active?.target.kind);
// The file's text shows when it is edited, and when its conflicts are
// settled in it.
const showsText = $derived(
	hasText &&
		((kind === "file" && !editor.read.current) ||
			(kind === "merge" && editor.merge.mergeable)),
);
</script>

<div class="editor" {@attach editor.announce}>
	<!-- The header moves into the panel's, so it needs a parent of its own. -->
	<div>
		<div class="header" {@attach context.header}>
			<EditorTabs {editor} keysFor={context.commands.keysFor} />
		</div>
	</div>
	{#if editor.problem}
		<p class="note problem">{editor.problem}</p>
	{/if}
	<EditorNotice {editor} />
	<div class="sides">
		<div class="main">
			{#if kind === "merge"}
				<MergePane {editor} keysFor={context.commands.keysFor} />
			{/if}
			<div
				class={["code", { hidden: !showsText, result: kind === "merge" }]}
				{@attach editor.view.attach}
				{@attach editor.menu.code}
			></div>
			{#if kind === "diff" || kind === "commit" || kind === "branch"}
				<div
					class="code"
					{@attach editor.diffView.attach}
					{@attach editor.menu.code}
				></div>
				{#if editor.diffProblem}
					<p class="note">{editor.diffProblem}</p>
				{/if}
			{/if}
			<MarkdownPane {editor} />
			<ImagePane {editor} />
			<ArtifactPane
				artifact={editor.artifact}
				fetch={editor.fetchImage}
				zoom={editor.zoom}
			/>
			{#if editor.active === undefined}
				<p class="note">
					No file is open. Pick one in the files panel, or use Go to file.
				</p>
			{:else if kind === "report" &&
				editor.report.loaded &&
				editor.report.text === undefined}
				<p class="note">No review for this worktree.</p>
			{:else if reason && kind === "file" && editor.read.current !== "image"}
				<p class="note">{unreadable[reason]}</p>
			{/if}
		</div>
		<SplitPane {editor} />
	</div>
	<AnnotationComposer annotations={editor.annotations} />
</div>

<style>
.editor {
	flex: 1;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

.header {
	height: 100%;
}

/* The tabs' file, and the one beside it when the panel is split. */
.sides {
	display: flex;
	flex: 1;
	min-height: 0;
}

.main {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	/* The merge view drops its side panes when its half is narrow. */
	container-type: inline-size;
}

.code {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}

/* The merged text gets more room than the sides above it. */
.code.result {
	flex: 3;
}

.hidden {
	display: none;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
}

.problem {
	color: var(--color-state-error);
}
</style>
