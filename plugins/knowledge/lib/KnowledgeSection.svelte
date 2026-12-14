<script lang="ts">
import type { SectionProps } from "@yaa/plugin-api/ui";
import { onDestroy, untrack } from "svelte";
import ActivityView from "./ActivityView.svelte";
import DocumentView from "./DocumentView.svelte";
import Drawer from "./Drawer.svelte";
import FactsView from "./FactsView.svelte";
import InboxView from "./InboxView.svelte";
import { createKnowledge } from "./knowledge.svelte.ts";
import ModelsView from "./ModelsView.svelte";
import SearchView from "./SearchView.svelte";
import SpaceView from "./SpaceView.svelte";
import { registerSectionKeys } from "./section-keys.svelte.ts";

let { section }: SectionProps = $props();
const context = untrack(() => section);
const knowledge = createKnowledge(context);
const keys = registerSectionKeys(context, knowledge);
onDestroy(knowledge.dispose);
</script>

<div class="menu" {@attach section.menu}>
	<Drawer {knowledge} {keys} />
</div>

<div class="knowledge">
	{#if knowledge.place.kind === "search"}
		<SearchView {knowledge} {keys} />
	{:else if knowledge.place.kind === "facts"}
		<FactsView {knowledge} {keys} />
	{:else if knowledge.place.kind === "inbox"}
		<InboxView {knowledge} {keys} />
	{:else if knowledge.place.kind === "activity"}
		<ActivityView {knowledge} />
	{:else if knowledge.place.kind === "models"}
		<ModelsView {knowledge} />
	{:else if knowledge.place.kind === "space"}
		<SpaceView
			{knowledge}
			{keys}
			space={knowledge.place.space}
			tab={knowledge.place.tab}
		/>
	{:else}
		<DocumentView {knowledge} {keys} />
	{/if}
	{#if knowledge.problem}
		<p class="problem" role="alert">{knowledge.problem}</p>
	{/if}
</div>

<style>
.menu {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.knowledge {
	position: relative;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.problem {
	flex: none;
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	color: var(--color-state-error);
	font-size: var(--text-sm);
}
</style>
