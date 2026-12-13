<script lang="ts">
import {
	Activity,
	Boxes,
	FolderPlus,
	Inbox,
	LoaderCircle,
	Lock,
	Pin,
	Search,
} from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { homePath, localNote } from "../format.ts";
import DrawerRow from "./DrawerRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import { sourceIcon } from "./source-icon.ts";
import { spaceIcon } from "./space-icon.ts";

let { knowledge }: { knowledge: Knowledge } = $props();
</script>

<div class="head">Knowledge</div>
<nav class="list" aria-label="Knowledge">
	<DrawerRow
		icon={Search}
		label="Search"
		selected={knowledge.isAt({ kind: "search" })}
		onclick={() => knowledge.go({ kind: "search" })}
	/>
	<DrawerRow
		icon={Pin}
		label="Facts"
		detail={String(knowledge.facts.length)}
		selected={knowledge.isAt({ kind: "facts" })}
		onclick={() => knowledge.go({ kind: "facts" })}
	/>
	<DrawerRow
		icon={Inbox}
		label="Inbox"
		detail={knowledge.inboxCount > 0 ? String(knowledge.inboxCount) : undefined}
		selected={knowledge.isAt({ kind: "inbox" })}
		onclick={() => knowledge.go({ kind: "inbox" })}
	/>
	<DrawerRow
		icon={knowledge.busy ? LoaderCircle : Activity}
		label="Activity"
		detail={knowledge.activity.failed.length > 0
			? `${knowledge.activity.failed.length} failed`
			: undefined}
		selected={knowledge.isAt({ kind: "activity" })}
		onclick={() => knowledge.go({ kind: "activity" })}
	/>
	<DrawerRow
		icon={Boxes}
		label="Models"
		detail={`${knowledge.readyModels} of ${knowledge.models.length}`}
		selected={knowledge.isAt({ kind: "models" })}
		onclick={() => knowledge.go({ kind: "models" })}
	/>

	<div class="heading">Spaces</div>
	{#each knowledge.spaces as space (space.id)}
		<DrawerRow
			icon={spaceIcon(space.kind)}
			label={space.name}
			detail={space.documents.toLocaleString("en")}
			local={space.privacy === "local"}
			selected={knowledge.isAt({ kind: "space", space: space.id })}
			onclick={() => knowledge.go({ kind: "space", space: space.id })}
		/>
	{/each}

	<div class="heading">
		<span>Sources</span>
		<IconButton
			icon={FolderPlus}
			label="Watch a folder in Work"
			onclick={() => void knowledge.addFolder("work", "watch")}
		/>
	</div>
	{#each knowledge.sources as source (source.id)}
		<DrawerRow
			icon={sourceIcon(source)}
			label={source.name}
			detail={source.error === null
				? knowledge.spaceName(source.space)
				: "Failed"}
			title={source.error ??
				(source.kind === "folder" ? homePath(source.ref) : source.name)}
			onclick={() => knowledge.go({ kind: "space", space: source.space })}
		/>
	{:else}
		<p class="empty">
			No sources yet. Follow a folder, or a project's issues from its space.
		</p>
	{/each}
</nav>
{#if localNote(knowledge.spaces) !== ""}
	<p class="foot"><Lock size={12} /> {localNote(knowledge.spaces)}</p>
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
.empty,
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
