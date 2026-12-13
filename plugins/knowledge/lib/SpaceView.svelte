<script lang="ts">
import {
	ClipboardPaste,
	FilePlus,
	FolderInput,
	FolderSync,
} from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { count } from "../format.ts";
import DocumentTable from "./DocumentTable.svelte";
import DropHint from "./DropHint.svelte";
import { createDropZone } from "./drop-zone.svelte.ts";
import FilterBar from "./FilterBar.svelte";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import Page from "./Page.svelte";
import PasteForm from "./PasteForm.svelte";
import SourcePicker from "./SourcePicker.svelte";
import SpaceAccess from "./SpaceAccess.svelte";
import SpacePlugins from "./SpacePlugins.svelte";
import SpaceProcessing from "./SpaceProcessing.svelte";
import SpaceSources from "./SpaceSources.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A space: who reads it, the sources that feed it, what processes its
// documents and its documents, with ways to add more. Files dropped anywhere on it are added to it.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: string } = $props();

const info = $derived(knowledge.spaces.find((s) => s.id === space));
const name = $derived(info?.name ?? space);
let pasting = $state(false);
let scroller = $state<HTMLElement>();
const zone = createDropZone((files) => void knowledge.drop(space, files));
</script>

<section
	class="space"
	aria-label={`Drop files on ${name}`}
	ondragover={zone.ondragover}
	ondragleave={zone.ondragleave}
	ondrop={zone.ondrop}
>
	<Page
		title={name}
		description={`${count(info?.documents ?? 0, "document", "documents")}${info?.privacy === "local" ? " · local only" : ""} · drop files here to add them`}
		wide
		bind:scroller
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
			<SourcePicker {knowledge} {space} />
			<IconButton
				icon={ClipboardPaste}
				label="Paste text as a document"
				pressed={pasting}
				onclick={() => {
					pasting = !pasting;
				}}
			/>
		{/snippet}
		{#if pasting}
			<Group title="Paste text">
				<PasteForm
					oncancel={() => {
						pasting = false;
					}}
					onsave={(title, text) => {
						pasting = false;
						void knowledge.pasteText(space, title, text);
					}}
				/>
			</Group>
		{/if}
		{#if info !== undefined}
			<SpaceAccess {knowledge} space={info} />
			<SpacePlugins {knowledge} space={info} />
		{/if}
		<SpaceSources {knowledge} {space} />
		{#if info !== undefined}
			{#key info.id}
				<SpaceProcessing {knowledge} space={info} />
			{/key}
		{/if}
		<FilterBar
			facets={knowledge.facets}
			filters={knowledge.spaceFilters}
			sources={knowledge.sources}
		/>
		<Group title="Documents" detail={knowledge.total.toLocaleString("en")}>
			{#if scroller}
				<DocumentTable {knowledge} {keys} {scroller} />
			{/if}
		</Group>
	</Page>
	{#if zone.dragging}
		<DropHint {name} />
	{/if}
</section>

<style>
.space {
	position: relative;
	height: 100%;
	min-height: 0;
}
</style>
