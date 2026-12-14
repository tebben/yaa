<script lang="ts">
import { Eye } from "@lucide/svelte";
import { readersText, type SpaceTab } from "../format.ts";
import AddMenu from "./AddMenu.svelte";
import DocumentPreview from "./DocumentPreview.svelte";
import DropHint from "./DropHint.svelte";
import { createDropZone } from "./drop-zone.svelte.ts";
import Group from "./Group.svelte";
import KeysBar from "./KeysBar.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import PasteForm from "./PasteForm.svelte";
import SpaceDocuments from "./SpaceDocuments.svelte";
import SpaceOverview from "./SpaceOverview.svelte";
import SpaceSearch from "./SpaceSearch.svelte";
import SpaceSearchField from "./SpaceSearchField.svelte";
import SpaceSettings from "./SpaceSettings.svelte";
import SpaceSources from "./SpaceSources.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import { spaceIcon } from "./space-icon.ts";

// A space (docs/spec/16-knowledge-base.md, Knowledge section): its name,
// who reads it, a search inside it and what adds to it; then its tabs, an
// overview, its documents, its sources and its settings. A search replaces
// the tab while it has a query. Files dropped anywhere on it are added.
let {
	knowledge,
	keys,
	space,
	tab,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	space: string;
	tab: SpaceTab;
} = $props();

const info = $derived(knowledge.spaces.find((s) => s.id === space));
const name = $derived(info?.name ?? space);
const Icon = $derived(spaceIcon(info ?? { kind: "user", icon: null }));
const sources = $derived(
	knowledge.sources.filter((source) => source.space === space).length,
);
const tabs = $derived([
	{ id: "overview" as const, label: "Overview", count: undefined },
	{ id: "documents" as const, label: "Documents", count: info?.documents },
	{ id: "sources" as const, label: "Sources", count: sources },
	{ id: "settings" as const, label: "Settings", count: undefined },
]);
const searching = $derived(knowledge.spaceQuery.trim() !== "");
const zone = createDropZone((files) => void knowledge.drop(space, files));
// The document picked in the list shows beside the whole space.
const previewing = $derived(
	tab === "documents" && !searching && knowledge.preview !== undefined,
);
</script>

<section
	class="space"
	class:previewing
	aria-label={name}
	ondragover={zone.ondragover}
	ondragleave={zone.ondragleave}
	ondrop={zone.ondrop}
>
	<div class="main">
		<header class="head">
			<span class="icon"><Icon size={16} /></span>
			<h1>{name}</h1>
			{#if info !== undefined}
				<button
					type="button"
					class="readers"
					title="Who reads it: change it in Settings"
					onclick={() => knowledge.openSpace(space, "settings")}
				>
					<Eye size={13} />
					{readersText(info, knowledge.readers)}
				</button>
			{/if}
			<span class="grow"></span>
			<SpaceSearchField {knowledge} {keys} {name} {searching} />
			<AddMenu
				{knowledge}
				{space}
				bind:open={keys.adding}
				onpaste={() => {
					keys.pasting = true;
				}}
			/>
		</header>
		<div class="tabs" role="tablist" aria-label={`${name}'s views`}>
			{#each tabs as entry, index (entry.id)}
				<button
					type="button"
					role="tab"
					class="tab"
					aria-selected={!searching && tab === entry.id}
					title={`${entry.label} (${index + 1})`}
					onclick={() => {
						knowledge.setSpaceQuery("");
						knowledge.openSpace(space, entry.id);
					}}
				>
					{entry.label}
					{#if entry.count !== undefined}
						<span class="count">{entry.count.toLocaleString("en")}</span>
					{/if}
				</button>
			{/each}
			{#if searching}
				<span class="results-note">Results in {name} · Esc goes back</span>
			{/if}
		</div>
		<div class="body">
			{#if keys.pasting}
				<div class="paste">
					<Group title="Paste text">
						<PasteForm
							oncancel={() => {
								keys.pasting = false;
							}}
							onsave={(title, text) => {
								keys.pasting = false;
								void knowledge.pasteText(space, title, text);
							}}
						/>
					</Group>
				</div>
			{/if}
			{#if searching}
				<div class="scroll"><SpaceSearch {knowledge} {keys} /></div>
			{:else if tab === "documents"}
				<SpaceDocuments {knowledge} {keys} {space} />
			{:else}
				<div class="scroll">
					{#if tab === "overview" && info !== undefined}
						<SpaceOverview {knowledge} space={info} />
					{:else if tab === "sources"}
						<SpaceSources {knowledge} {space} />
					{:else if tab === "settings" && info !== undefined}
						{#key info.id}
							<SpaceSettings {knowledge} space={info} />
						{/key}
					{/if}
				</div>
			{/if}
		</div>
		{#if tab !== "documents" || searching}
			<KeysBar
				keys={[
					{ keys: ["1", "2", "3", "4"], label: "tabs" },
					{ keys: ["/"], label: `search ${name}` },
					{ keys: ["a"], label: "add" },
					{
						keys: keys.keys("knowledge.searchAll"),
						label: "search all spaces",
					},
				]}
			/>
		{/if}
	</div>
	{#if previewing && knowledge.preview !== undefined}
		<DocumentPreview {knowledge} content={knowledge.preview} />
	{/if}
	{#if zone.dragging}
		<DropHint {name} />
	{/if}
</section>

<style>
.space {
	position: relative;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	height: 100%;
	min-height: 0;
}
.space.previewing {
	grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
}
.main {
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}
.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2_5) var(--spacing-4) var(--spacing-1);
}
.icon {
	display: flex;
	color: var(--color-text-soft);
}
h1 {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-semibold);
	white-space: nowrap;
}
.readers {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	padding: var(--spacing-0_5) var(--spacing-2);
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-chip);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.readers:hover {
	background: var(--color-hover);
	color: var(--color-text);
}
.grow {
	flex: 1;
}
.tabs {
	display: flex;
	flex: none;
	gap: var(--spacing-1);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.tab {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2);
	border-bottom: 2px solid transparent;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.tab:hover {
	color: var(--color-text);
}
.tab[aria-selected="true"] {
	border-bottom-color: var(--color-accent);
	color: var(--color-text);
}
.results-note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
.results-note {
	align-self: center;
	margin-left: auto;
}
.count {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}
.paste {
	flex: none;
	padding: var(--spacing-3) var(--spacing-4) 0;
}
.scroll {
	flex: 1;
	min-height: 0;
	padding: var(--spacing-4);
	overflow: hidden auto;
}
</style>
