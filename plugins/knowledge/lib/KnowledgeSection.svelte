<script lang="ts">
import type { SectionProps } from "@yaa/plugin-api/ui";
import { onDestroy, untrack } from "svelte";
import ActivityView from "./ActivityView.svelte";
import Drawer from "./Drawer.svelte";
import HeaderEnd from "./HeaderEnd.svelte";
import InboxView from "./InboxView.svelte";
import { createKnowledge } from "./knowledge.svelte.ts";
import ModelsView from "./ModelsView.svelte";
import SpaceScreen from "./SpaceScreen.svelte";
import SpaceSettings from "./SpaceSettings.svelte";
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
<div class="end" {@attach section.headerEnd}>
	<HeaderEnd {knowledge} />
</div>

<div class="knowledge">
	{#if knowledge.place.kind === "inbox"}
		<InboxView {knowledge} {keys} />
	{:else if knowledge.place.kind === "activity"}
		<ActivityView {knowledge} />
	{:else if knowledge.place.kind === "models"}
		<ModelsView {knowledge} />
	{:else if knowledge.place.kind === "settings"}
		{@const space = knowledge.spaceOf(knowledge.place.space)}
		{#if space !== undefined}
			<div class="panels">
				{#key space.id}
					<SpaceSettings {knowledge} {space} />
				{/key}
			</div>
		{/if}
	{:else}
		<SpaceScreen {knowledge} {keys} place={knowledge.place} />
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
.end {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}
.knowledge {
	position: relative;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.panels {
	height: 100%;
	min-height: 0;
	padding: var(--spacing-panel-gap);
	background: var(--color-grid);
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
