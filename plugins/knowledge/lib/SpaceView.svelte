<script lang="ts">
import { Eye, Search } from "@lucide/svelte";
import { TextField } from "@yaa/ui";
import { readersText } from "../format.ts";
import AddMenu from "./AddMenu.svelte";
import DropHint from "./DropHint.svelte";
import { createDropZone } from "./drop-zone.svelte.ts";
import Group from "./Group.svelte";
import KeysBar from "./KeysBar.svelte";
import type { Knowledge, SpaceTab } from "./knowledge.svelte.ts";
import PasteForm from "./PasteForm.svelte";
import SpaceDocuments from "./SpaceDocuments.svelte";
import SpaceOverview from "./SpaceOverview.svelte";
import SpaceSearch from "./SpaceSearch.svelte";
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
</script>

<section
	class="space"
	aria-label={name}
	ondragover={zone.ondragover}
	ondragleave={zone.ondragleave}
	ondrop={zone.ondrop}
>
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
		<span class="search">
			<TextField
				icon={Search}
				value={knowledge.spaceQuery}
				placeholder={`Search ${name}`}
				aria-label={`Search ${name}`}
				oninput={(event) => knowledge.setSpaceQuery(event.currentTarget.value)}
				onkeydown={(event) => {
					if (event.key === "Escape" && knowledge.spaceQuery !== "") {
						event.preventDefault();
						event.stopPropagation();
						knowledge.setSpaceQuery("");
					}
				}}
				{@attach keys.spaceSearch}
			/>
		</span>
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
				{ keys: keys.keys("knowledge.searchAll"), label: "search all spaces" },
			]}
		/>
	{/if}
	{#if zone.dragging}
		<DropHint {name} />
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
.search {
	width: var(--spacing-field);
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
