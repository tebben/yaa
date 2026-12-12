<script lang="ts">
import {
	Activity,
	Folder,
	FolderPlus,
	FolderSync,
	Inbox,
	LoaderCircle,
	Lock,
	Pin,
	Search,
} from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import DrawerRow from "./DrawerRow.svelte";
import type { Knowledge, Place } from "./knowledge.svelte.ts";
import { spaceIcon } from "./space-icon.ts";

let { knowledge }: { knowledge: Knowledge } = $props();

const at = (place: Place) =>
	knowledge.place.kind === place.kind &&
	(place.kind !== "space" ||
		(knowledge.place.kind === "space" &&
			knowledge.place.space === place.space));
const home = (path: string) =>
	path.replace(/^\/home\/[^/]+|^\/Users\/[^/]+/, "~");
</script>

<div class="head">Knowledge</div>
<nav class="list" aria-label="Knowledge">
	<DrawerRow
		icon={Search}
		label="Search"
		selected={at({ kind: "search" })}
		onclick={() => knowledge.go({ kind: "search" })}
	/>
	<DrawerRow
		icon={Pin}
		label="Facts"
		detail={String(knowledge.facts.length)}
		selected={at({ kind: "facts" })}
		onclick={() => knowledge.go({ kind: "facts" })}
	/>
	<DrawerRow
		icon={Inbox}
		label="Inbox"
		detail={knowledge.inbox.length > 0
			? String(knowledge.inbox.length)
			: undefined}
		selected={at({ kind: "inbox" })}
		onclick={() => knowledge.go({ kind: "inbox" })}
	/>
	<DrawerRow
		icon={knowledge.busy ? LoaderCircle : Activity}
		label="Activity"
		detail={knowledge.activity.failed.length > 0
			? `${knowledge.activity.failed.length} failed`
			: undefined}
		selected={at({ kind: "activity" })}
		onclick={() => knowledge.go({ kind: "activity" })}
	/>

	<div class="heading">Spaces</div>
	{#each knowledge.spaces as space (space.id)}
		<DrawerRow
			icon={spaceIcon(space.kind)}
			label={space.name}
			detail={space.documents.toLocaleString("en")}
			local={space.privacy === "local"}
			selected={at({ kind: "space", space: space.id })}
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
			icon={source.mode === "watch" ? FolderSync : Folder}
			label={home(source.path)}
			detail={source.mode}
			mono
			title={source.path}
		/>
	{:else}
		<p class="empty">No folders yet. Add one to keep it in sync.</p>
	{/each}
</nav>
{#if knowledge.spaces.some((space) => space.privacy === "local")}
	<p class="foot">
		<Lock size={12} /> Personal is local only: agents never read it.
	</p>
{/if}

<style>
.head {
	display: flex;
	flex: none;
	align-items: center;
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	font-weight: var(--font-weight-medium);
}
.list {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	padding: var(--spacing-2) 0;
	overflow: hidden auto;
}
.heading {
	display: flex;
	align-items: center;
	justify-content: space-between;
	height: var(--spacing-control);
	margin-top: var(--spacing-3);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.empty,
.foot {
	margin: 0;
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.foot {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
</style>
