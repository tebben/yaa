<script lang="ts">
import { Clock, ListFilter, RefreshCw } from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";
import { ago } from "@yaa/ui";
import { sourceLabel, sourceReads } from "../format.ts";
import FollowSheet from "./FollowSheet.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import StopFollowing from "./StopFollowing.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import { sourceIcon } from "./source-icon.ts";

// The source the table shows: what it reads, when it last synced, what the
// user deleted of it, which a press adds again, the files that wait to stay
// unchanged, and what changes it: a filter, or a folder's sheet.
let {
	knowledge,
	keys,
	source,
}: { knowledge: Knowledge; keys: SectionKeys; source: KbSource } = $props();

let editing = $state(false);
let stopping = $state(false);
const Icon = $derived(sourceIcon(source));
const filtered = $derived(
	source.kind === "issues" || source.kind === "requests",
);
const folder = $derived(source.kind === "folder" || source.kind === "files");
</script>

<div class="bar">
	<div class="title">
		<span class="icon"><Icon size={14} /></span>
		<span class="name">{sourceLabel(source)}</span>
		<span class="synced">
			{source.syncedAt === null
				? "not synced yet"
				: `synced ${ago(source.syncedAt, Date.now())}`}
		</span>
	</div>
	<div class="reads">
		{#if source.error !== null}
			<span class="error">{source.error}</span> ·
		{/if}
		{sourceReads(source, knowledge.drives)}
		{#if source.deleted > 0}
			·
			<button
				type="button"
				class="link"
				title="Add them again"
				onclick={() => void knowledge.restoreSource(source.id)}
			>
				{source.deleted} deleted
			</button>
		{/if}
	</div>
	{#if source.waiting.length > 0}
		<div class="waiting">
			<Clock size={12} />{source.waiting.length} waiting:
			{source.waiting.join(", ")}
		</div>
	{/if}
	<div class="actions">
		{#if filtered}
			<button type="button" class="small" onclick={() => (editing = true)}>
				<ListFilter size={12} />Edit filter
			</button>
		{/if}
		<button
			type="button"
			class="small"
			onclick={() => void knowledge.syncSource(source.id)}
		>
			<RefreshCw size={12} />Sync now
		</button>
		{#if folder}
			<button
				type="button"
				class="small"
				onclick={() =>
					(keys.sheet = { kind: "folder", of: { kind: "edit", source } })}
			>
				Edit
			</button>
		{/if}
		<button type="button" class="small" onclick={() => (stopping = true)}>
			Stop following
		</button>
	</div>
</div>
{#if editing}
	<FollowSheet
		{knowledge}
		space={source.space}
		option={{ kind: source.kind, ref: source.ref, name: source.name }}
		filter={source.filter}
		onsave={(filter) => void knowledge.updateSource(source.id, filter)}
		onclose={() => (editing = false)}
	/>
{/if}
{#if stopping}
	<StopFollowing {knowledge} {source} onclose={() => (stopping = false)} />
{/if}

<style>
.bar {
	flex: none;
	padding: var(--spacing-2_5) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-menu);
}
.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	font-weight: var(--font-weight-medium);
}
.icon {
	display: flex;
	color: var(--color-tone-green);
}
.name {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.synced {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: normal;
}
.reads {
	margin: var(--spacing-0_5) 0 var(--spacing-2)
		calc(var(--spacing-4) + var(--spacing-1_5));
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.waiting {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	margin: calc(var(--spacing-2) * -1) 0 var(--spacing-2)
		calc(var(--spacing-4) + var(--spacing-1_5));
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.error {
	color: var(--color-state-error);
}
.link {
	color: var(--color-accent);
}
.actions {
	display: flex;
	gap: var(--spacing-1_5);
	margin-left: calc(var(--spacing-4) + var(--spacing-1_5));
}
.small {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: calc(var(--spacing-row) - 2px);
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}
.small:hover {
	background: var(--color-hover);
}
</style>
