<script lang="ts">
import {
	ClipboardPaste,
	FilePlus,
	FolderInput,
	FolderSync,
	Lock,
} from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { count } from "../format.ts";
import DocumentTable from "./DocumentTable.svelte";
import DropHint from "./DropHint.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import PasteForm from "./PasteForm.svelte";
import ProjectToggles from "./ProjectToggles.svelte";
import ViewHead from "./ViewHead.svelte";

// A space's documents, how to add more, and for Work which projects' agents
// may read it. Files dropped anywhere on it are added to it.
let { knowledge, space }: { knowledge: Knowledge; space: string } = $props();

const info = $derived(knowledge.spaces.find((s) => s.id === space));
let pasting = $state(false);
let dragging = $state(false);
const readers = $derived(
	info === undefined
		? ""
		: info.privacy === "local"
			? "local only"
			: info.kind === "project"
				? "its project's agents"
				: "agents of granted projects",
);
</script>

<section
	class="space"
	aria-label={info?.name ?? space}
	ondragover={(event) => {
		if (!event.dataTransfer?.types.includes("Files")) return;
		event.preventDefault();
		dragging = true;
	}}
	ondragleave={(event) => {
		const to = event.relatedTarget;
		if (!(to instanceof Node && event.currentTarget.contains(to)))
			dragging = false;
	}}
	ondrop={(event) => {
		event.preventDefault();
		dragging = false;
		void knowledge.drop(space, [...(event.dataTransfer?.files ?? [])]);
	}}
>
	<ViewHead
		title={info?.name ?? space}
		detail={`${count(knowledge.total, "document", "documents")} · ${readers}`}
	>
		{#snippet actions()}
			<IconButton
				icon={FilePlus}
				label="Add files"
				onclick={() => void knowledge.addFiles(space)}
			/>
			<IconButton
				icon={FolderInput}
				label="Add a folder once"
				onclick={() => void knowledge.addFolder(space, "once")}
			/>
			<IconButton
				icon={FolderSync}
				label="Keep a folder in sync"
				onclick={() => void knowledge.addFolder(space, "watch")}
			/>
			<IconButton
				icon={ClipboardPaste}
				label="Paste text"
				pressed={pasting}
				onclick={() => {
					pasting = !pasting;
				}}
			/>
		{/snippet}
	</ViewHead>
	{#if pasting}
		<PasteForm
			oncancel={() => {
				pasting = false;
			}}
			onsave={(title, text) => {
				pasting = false;
				void knowledge.pasteText(space, title, text);
			}}
		/>
	{/if}
	{#if info?.kind === "work"}
		<div class="grants">
			<span class="label">Projects whose agents may read {info.name}</span>
			<ProjectToggles
				projects={knowledge.projects}
				chosen={knowledge.grants}
				ontoggle={(project, on) => void knowledge.grant(space, project, on)}
			/>
		</div>
	{:else if info?.privacy === "local"}
		<p class="local">
			<Lock size={12} /> Only you and local models read {info.name}. Agents
			never do.
		</p>
	{/if}
	<div class="documents">
		<DocumentTable
			documents={knowledge.documents}
			onopen={(id) => knowledge.openDocument(id)}
		/>
	</div>
	{#if dragging}
		<DropHint name={info?.name ?? space} />
	{/if}
</section>

<style>
.space {
	position: relative;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.grants,
.local {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.documents {
	flex: 1;
	min-height: 0;
	padding: var(--spacing-1) 0;
	overflow-y: auto;
}
</style>
