<script lang="ts">
import { RefreshCw } from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { count, filterText, homePath, sourceNote } from "../format.ts";
import FollowSheet from "./FollowSheet.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingsBlock from "./SettingsBlock.svelte";
import StopFollowing from "./StopFollowing.svelte";
import { sourceIcon } from "./source-icon.ts";

// The sources that feed a space: each with what it reads, how many
// documents it gave and when it last read or why that failed; to read
// again, to change what an issue or change request source reads, or to stop
// following, under a Followed heading. `compact` lists them without their
// actions or heading, what they gave beside them, as the overview does.
let {
	knowledge,
	space,
	compact = false,
}: { knowledge: Knowledge; space: string; compact?: boolean } = $props();

const followed = $derived(
	knowledge.sources.filter((source) => source.space === space),
);
let editing = $state<KbSource | undefined>(undefined);
let stopping = $state<KbSource | undefined>(undefined);
</script>

{#snippet list()}
	<ul class="list">
		{#each followed as source (source.id)}
			{@const Icon = sourceIcon(source)}
			<li class="row" class:full={!compact}>
				<span class="icon"><Icon size={14} /></span>
				<span class="text">
					<span
						class={["name", source.kind === "folder" && "path"]}
						title={source.kind === "folder" ? source.ref : source.name}
						>{source.kind === "folder"
							? homePath(source.ref)
							: source.name}</span
					>
					<span class="note"
						>{source.kind === "folder"
							? source.mode === "watch"
								? "folder · kept in sync"
								: "folder · read once"
							: filterText(source.filter, source.kind)}</span
					>
					{#if !compact}
						{@render status(source)}
					{/if}
				</span>
				{#if compact}
					<span class="side">
						<span class="count">{count(source.documents, "doc", "docs")}</span>
						{@render status(source)}
					</span>
				{:else}
					<span class="actions">
						<Button onclick={() => void knowledge.syncSource(source.id)}>
							<RefreshCw size={13} />
							Read now
						</Button>
						{#if source.kind === "issues" || source.kind === "requests"}
							<Button
								onclick={() => {
									editing = source;
								}}
								>Edit</Button
							>
						{/if}
						<Button
							onclick={() => {
								stopping = source;
							}}
							>Stop following</Button
						>
					</span>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet status(source: KbSource)}
	{#if source.error !== null}
		<span class="note failed" title={source.error}>{source.error}</span>
	{:else}
		<span class="note"
			>{compact
				? sourceNote(source, Date.now())
				: `${count(source.documents, "document", "documents")} · ${sourceNote(source, Date.now())}`}</span
		>
	{/if}
{/snippet}

{#if followed.length === 0}
	<p class="empty">
		Nothing feeds this space yet. Use Add to keep a folder in sync or follow a
		project's issues or change requests.
	</p>
{:else if compact}
	{@render list()}
{:else}
	<div class="page">
		<SettingsBlock title="Followed" count={followed.length}>
			{@render list()}
		</SettingsBlock>
	</div>
{/if}
{#if editing !== undefined}
	{@const source = editing}
	<FollowSheet
		{knowledge}
		{space}
		option={source}
		filter={source.filter}
		onsave={(filter) => void knowledge.updateSource(source.id, filter)}
		onclose={() => {
			editing = undefined;
		}}
	/>
{/if}
{#if stopping !== undefined}
	<StopFollowing
		{knowledge}
		source={stopping}
		onclose={() => {
			stopping = undefined;
		}}
	/>
{/if}

<style>
.list {
	margin: 0;
	padding: 0;
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	list-style: none;
}
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	padding: var(--spacing-2_5) var(--spacing-2) var(--spacing-2_5)
		var(--spacing-3_5);
}
.row.full {
	align-items: flex-start;
	padding: var(--spacing-3) var(--spacing-3) var(--spacing-3) var(--spacing-3_5);
}
.row.full .icon {
	padding-top: var(--spacing-0_5);
}
.actions {
	display: flex;
	flex: none;
	gap: var(--spacing-1_5);
}
.page {
	max-width: var(--spacing-finder-width);
	margin: 0 auto;
}
.row + .row {
	border-top: 1px solid var(--color-border);
}
.icon {
	display: flex;
	color: var(--color-text-muted);
}
.text,
.side {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-0_5);
	min-width: 0;
	font-size: var(--text-sm);
}
.side {
	flex: none;
	align-items: flex-end;
	max-width: 40%;
}
.name,
.note {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.path {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.note,
.count {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.failed {
	color: var(--color-state-error);
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
