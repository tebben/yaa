<script lang="ts">
import { Activity, Cpu, Inbox, Plus, Search } from "@lucide/svelte";
import { IconButton, Kbd } from "@yaa/ui";
import DrawerRow from "./DrawerRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import NewSpace from "./NewSpace.svelte";
import SpaceTree from "./SpaceTree.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The section's places, then its spaces: the user's own, with a button to
// make one, those of projects, and those of plugins and bots.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

let making = $state(false);
const own = $derived(knowledge.spaces.filter((s) => s.kind === "user"));
const projects = $derived(knowledge.spaces.filter((s) => s.kind === "project"));
const others = $derived(
	knowledge.spaces.filter((s) => s.kind === "plugin" || s.kind === "bot"),
);
const newSpace = () => {
	making = true;
};
</script>

<div class="head">
	<span>Knowledge</span>
	<IconButton icon={Plus} label="New space" onclick={newSpace} />
</div>
<nav class="list" aria-label="Knowledge">
	<button
		type="button"
		class={[
			"yaa-row everything",
			{ "yaa-row-selected": knowledge.isAt("search") },
		]}
		onclick={() => knowledge.openSearch()}
	>
		<Search size={14} />
		<span class="label">Search all spaces</span>
		<Kbd keys={keys.keys("knowledge.searchAll")} />
	</button>
	<DrawerRow
		icon={Inbox}
		label="Inbox"
		detail={knowledge.inboxCount > 0 ? String(knowledge.inboxCount) : undefined}
		badge
		selected={knowledge.isAt("inbox")}
		onclick={() => knowledge.go({ kind: "inbox" })}
	/>
	<DrawerRow
		icon={Activity}
		label="Activity"
		selected={knowledge.isAt("activity")}
		onclick={() => knowledge.go({ kind: "activity" })}
	/>
	<DrawerRow
		icon={Cpu}
		label="Models"
		detail={`${knowledge.readyModels} of ${knowledge.models.length}`}
		selected={knowledge.isAt("models")}
		onclick={() => knowledge.go({ kind: "models" })}
	/>

	<div class="heading">
		<span>Spaces</span>
		<IconButton icon={Plus} label="New space" onclick={newSpace} />
	</div>
	{#each own as space (space.id)}
		<SpaceTree {knowledge} {space} />
	{/each}
	{#if projects.length > 0}
		<div class="heading">Projects</div>
		{#each projects as space (space.id)}
			<SpaceTree {knowledge} {space} />
		{/each}
	{/if}
	{#if others.length > 0}
		<div class="heading">Plugins and bots</div>
		{#each others as space (space.id)}
			<SpaceTree {knowledge} {space} />
		{/each}
	{/if}
</nav>
{#if making}
	<NewSpace
		{knowledge}
		onclose={() => {
			making = false;
		}}
	/>
{/if}

<style>
.head {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-weight: var(--font-weight-medium);
}
.heading {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	height: var(--spacing-control);
	margin-top: var(--spacing-2_5);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.list {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	padding: var(--spacing-1_5) 0 var(--spacing-2);
	overflow: hidden auto;
}
.everything {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: calc(var(--spacing-control) + 2px);
	padding: 0 var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.label {
	flex: 1;
	text-align: left;
}
</style>
