<script lang="ts">
import {
	Activity,
	Boxes,
	Inbox,
	LoaderCircle,
	Lock,
	Pin,
	Plus,
	Search,
} from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { IconButton } from "@yaa/ui";
import { localNote } from "../format.ts";
import DrawerRow from "./DrawerRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import NewSpace from "./NewSpace.svelte";
import { spaceIcon } from "./space-icon.ts";

// The section's places, then the spaces: the user's own, with a button to
// make one, those of projects, and those of plugins and bots.
let { knowledge }: { knowledge: Knowledge } = $props();

let making = $state(false);
const own = $derived(knowledge.spaces.filter((s) => s.kind === "user"));
const projects = $derived(knowledge.spaces.filter((s) => s.kind === "project"));
const others = $derived(
	knowledge.spaces.filter((s) => s.kind === "plugin" || s.kind === "bot"),
);
const { done, total } = $derived(knowledge.progress);
</script>

{#snippet spaceRow(space: Space)}
	<DrawerRow
		icon={spaceIcon(space)}
		label={space.name}
		detail={space.documents.toLocaleString("en")}
		local={space.privacy === "local"}
		selected={knowledge.isAt("space", space.id)}
		onclick={() => knowledge.openSpace(space.id)}
	/>
{/snippet}

<div class="head">Knowledge</div>
<nav class="list" aria-label="Knowledge">
	<DrawerRow
		icon={Search}
		label="Search"
		selected={knowledge.isAt("search")}
		onclick={() => knowledge.go({ kind: "search" })}
	/>
	<DrawerRow
		icon={Pin}
		label="Facts"
		detail={String(knowledge.facts.length)}
		selected={knowledge.isAt("facts")}
		onclick={() => knowledge.go({ kind: "facts" })}
	/>
	<DrawerRow
		icon={Inbox}
		label="Inbox"
		detail={knowledge.inboxCount > 0 ? String(knowledge.inboxCount) : undefined}
		selected={knowledge.isAt("inbox")}
		onclick={() => knowledge.go({ kind: "inbox" })}
	/>
	<DrawerRow
		icon={knowledge.busy ? LoaderCircle : Activity}
		label="Activity"
		detail={knowledge.failedCount > 0
			? `${knowledge.failedCount} failed`
			: total > 0 && done < total
				? `${done}/${total}`
				: undefined}
		selected={knowledge.isAt("activity")}
		onclick={() => knowledge.go({ kind: "activity" })}
	/>
	<DrawerRow
		icon={Boxes}
		label="Models"
		detail={`${knowledge.readyModels} of ${knowledge.models.length}`}
		selected={knowledge.isAt("models")}
		onclick={() => knowledge.go({ kind: "models" })}
	/>

	<div class="heading">
		<span>Spaces</span>
		<IconButton
			icon={Plus}
			label="New space"
			onclick={() => {
				making = true;
			}}
		/>
	</div>
	{#each own as space (space.id)}
		{@render spaceRow(space)}
	{/each}

	{#if projects.length > 0}
		<div class="heading">Projects</div>
		{#each projects as space (space.id)}
			{@render spaceRow(space)}
		{/each}
	{/if}

	{#if others.length > 0}
		<div class="heading">Plugins and bots</div>
		{#each others as space (space.id)}
			{@render spaceRow(space)}
		{/each}
	{/if}
</nav>
{#if localNote(knowledge.spaces) !== ""}
	<p class="foot"><Lock size={12} /> {localNote(knowledge.spaces)}</p>
{/if}
{#if making}
	<NewSpace
		{knowledge}
		onclose={() => {
			making = false;
		}}
	/>
{/if}

<style>
.head,
.heading {
	display: flex;
	flex: none;
	align-items: center;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.head {
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid
		color-mix(in srgb, var(--color-border) 75%, transparent);
}
.heading {
	justify-content: space-between;
	height: var(--spacing-control);
	margin-top: var(--spacing-2_5);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
}
.list {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	padding: var(--spacing-1) 0 var(--spacing-2);
	overflow: hidden auto;
}
.foot {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	margin: 0;
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.foot {
	padding: var(--spacing-2) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
</style>
