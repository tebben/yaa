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
import PreviewRibbon from "./PreviewRibbon.svelte";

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
const hasText = $derived(editor.active?.document?.model !== undefined);
const kind = $derived(editor.active?.target.kind);
// The file's text shows when it is edited, and when its conflicts are
// settled in it.
const codeMirror = $derived(editor.engine === "codemirror");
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
			<EditorTabs {editor} />
		</div>
		{#if editor.read.toggleable}
			<PreviewRibbon
				read={editor.read}
				kind={editor.read.toggleable}
				keysFor={context.commands.keysFor}
			/>
		{/if}
	</div>
	{#if editor.problem}
		<p class="note problem">{editor.problem}</p>
	{/if}
	<EditorNotice {editor} />
	{#if kind === "merge"}
		<MergePane {editor} keysFor={context.commands.keysFor} />
	{/if}
	{#if codeMirror && editor.codeMirror.problem}
		<p class="note problem">{editor.codeMirror.problem}</p>
	{/if}
	<!-- Settling conflicts stays with Monaco, whichever engine is chosen. -->
	{#if !codeMirror || kind === "merge"}
		<div
			class={["code", { hidden: !showsText, result: kind === "merge" }]}
			{@attach editor.view.attach}
			{@attach editor.menu.code}
		></div>
	{:else}
		<div
			class={["code", { hidden: !showsText }]}
			{@attach editor.codeMirror.attachFile}
		></div>
	{/if}
	{#if kind === "diff" || kind === "commit" || kind === "branch"}
		{#if codeMirror}
			<div class="code diff" {@attach editor.codeMirror.attachDiff}></div>
		{:else}
			<div
				class="code"
				{@attach editor.diffView.attach}
				{@attach editor.menu.code}
			></div>
		{/if}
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
	<AnnotationComposer annotations={editor.annotations} />
</div>

<style>
.editor {
	flex: 1;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	/* The merge view drops its side panes when the panel is narrow. */
	container-type: inline-size;
}

.header {
	height: 100%;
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

.code :global(.text) {
	flex: 1;
	min-height: 0;
}

/* Monaco puts the cursor line's number at the gutter's left edge; it lines
   up with the relative numbers instead, set apart by its brighter colour. */
.code :global(.line-numbers .relative-current-line-number) {
	text-align: right;
}

/* CodeMirror's merge view scrolls its two sides as one. */
.code.diff :global(.cm-mergeView) {
	flex: 1;
	min-height: 0;
	overflow: auto;
}

.code :global(.vim) {
	padding: var(--spacing-1) var(--spacing-3);
	border-top: 1px solid color-mix(in srgb, var(--color-border) 75%, transparent);
	background: var(--color-panel-header);
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}

.code :global(.vim > span:first-child:not(:empty)) {
	display: inline-block;
	margin-right: var(--spacing-2);
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.03em;
	line-height: 1.5;
}

.code :global(.vim input) {
	border: none;
	outline: none;
	background: transparent;
	color: var(--color-text);
	font: inherit;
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
