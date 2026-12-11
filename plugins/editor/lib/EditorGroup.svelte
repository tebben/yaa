<script lang="ts">
import { untrack } from "svelte";
import AnnotationComposer from "./AnnotationComposer.svelte";
import ArtifactPane from "./ArtifactPane.svelte";
import EditorNotice from "./EditorNotice.svelte";
import type { EditorGroups, GroupKey } from "./editor-groups.svelte.ts";
import {
	createEditorPanel,
	type EditorPanelController,
} from "./editor-panel.svelte.ts";
import ImagePane from "./ImagePane.svelte";
import MarkdownPane from "./MarkdownPane.svelte";
import MergePane from "./MergePane.svelte";
import ReadRail from "./ReadRail.svelte";

// One group of the editor panel: the file its tabs show. Its tabs are drawn
// by the panel, in the header, so it hands its controller up.
let {
	groups,
	group,
	keysFor,
	onready,
}: {
	groups: EditorGroups;
	group: GroupKey;
	keysFor: (command: string) => readonly string[];
	onready: (editor: EditorPanelController | undefined) => void;
} = $props();
// A group keeps its place for as long as it is there.
const key = untrack(() => group);
const editor = createEditorPanel(untrack(() => groups.group(key)));
$effect(() => {
	untrack(() => onready(editor));
	return () => onready(undefined);
});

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

<div
	class="group"
	{@attach editor.announce}
	onfocusin={() => groups.focus(key)}
	onpointerdowncapture={() => groups.focus(key)}
>
	{#if editor.read.toggleable}
		<ReadRail read={editor.read} kind={editor.read.toggleable} {keysFor} />
	{/if}
	{#if editor.problem}
		<p class="note problem">{editor.problem}</p>
	{/if}
	<EditorNotice {editor} />
	{#if kind === "merge"}
		<MergePane {editor} {keysFor} />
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
	<AnnotationComposer annotations={editor.annotations} />
</div>

<style>
.group {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	/* The merge view drops its side panes when the group is narrow. */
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
