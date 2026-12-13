<script lang="ts">
import type { SectionProps } from "@yaa/plugin-api/ui";
import { onDestroy, untrack } from "svelte";
import BotPage from "./BotPage.svelte";
import BotsView from "./BotsView.svelte";
import Drawer from "./Drawer.svelte";
import RunsView from "./RunsView.svelte";
import { createWorkflowsSection } from "./section.svelte.ts";
import TriggersView from "./TriggersView.svelte";
import WorkflowView from "./WorkflowView.svelte";

let { section: context }: SectionProps = $props();
const section = createWorkflowsSection(untrack(() => context));
onDestroy(section.dispose);
</script>

<div class="menu" {@attach context.menu}>
	<Drawer {section} />
</div>

<div class="workflows">
	{#if section.place.kind === "workflow"}
		{#if section.workflow}
			<WorkflowView {section} {context} workflow={section.workflow} />
		{:else}
			<p class="note">This workflow is gone.</p>
		{/if}
	{:else if section.place.kind === "triggers"}
		<TriggersView {section} />
	{:else if section.place.kind === "bots"}
		<BotsView {section} />
	{:else if section.place.kind === "bot"}
		<BotPage {section} {context} id={section.place.id} />
	{:else}
		<RunsView {section} />
	{/if}
	{#if section.feed.problem}
		<p class="problem" role="alert">{section.feed.problem}</p>
	{/if}
</div>

<style>
.menu,
.workflows {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.note {
	padding: var(--spacing-4);
	color: var(--color-text-muted);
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
