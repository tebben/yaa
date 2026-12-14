<script lang="ts">
import { Info } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button, Checkbox, Switch, TextField } from "@yaa/ui";
import { SvelteSet } from "svelte/reactivity";
import { count, parseTags } from "../format.ts";
import { leaveOnEnter } from "./document-fields.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingsBlock from "./SettingsBlock.svelte";
import TagChip from "./TagChip.svelte";

// A space's tags (docs/spec/16-knowledge-base.md, Tags): the list the
// summary model picks from, each with its menu; whether the model suggests
// new ones; and those it suggested for three documents or more, to accept
// or dismiss together. Changing the list never retags a document.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

let adding = $state("");
let renaming = $state<string | undefined>(undefined);
let renamed = $state("");
const ticked = new SvelteSet<string>();
const counts = $derived(
	new Map(knowledge.facets.tags.map((tag) => [tag.value, tag.documents])),
);
const vocabulary = $derived(space.settings.vocabulary);
const suggested = $derived(knowledge.suggestions.map((tag) => tag.value));
const chosen = $derived(suggested.filter((tag) => ticked.has(tag)));

const add = () => {
	const tags = parseTags(adding);
	adding = "";
	if (tags.length === 0) return;
	void knowledge.updateSpace(space.id, {
		vocabulary: [...new Set([...vocabulary, ...tags])],
	});
};
const rename = () => {
	const from = renaming;
	const to = renamed.trim();
	renaming = undefined;
	if (from !== undefined && to !== "" && to !== from)
		void knowledge.renameTag(space.id, from, to);
};
const settle = (accept: boolean, tags: readonly string[]) => {
	for (const tag of tags) ticked.delete(tag);
	void (accept
		? knowledge.acceptSuggestions(space.id, tags)
		: knowledge.dismissSuggestions(space.id, tags));
};
const focus = (element: HTMLInputElement) => {
	element.focus();
};
</script>

<SettingsBlock title="Tags">
	{#snippet actions()}
		<Button variant="ghost" onclick={() => void knowledge.resetTags(space.id)}
			>Tag again</Button
		>
	{/snippet}
	<div class="card">
		<div class="chips">
			{#each vocabulary as tag (tag)}
				{#if renaming === tag}
					<span class="rename">
						<TextField
							bind:value={renamed}
							aria-label={`New name for ${tag}`}
							onkeydown={(event) => {
								if (event.key === "Enter") rename();
								if (event.key === "Escape") renaming = undefined;
							}}
							onblur={rename}
							{@attach focus}
						/>
					</span>
				{:else}
					<TagChip
						{tag}
						documents={counts.get(tag)}
						onshow={() => {
							knowledge.openSpace(space.id, "documents");
							knowledge.spaceFilters.toggleTag(tag);
						}}
						onrename={() => {
							renaming = tag;
							renamed = tag;
						}}
						onremove={() => void knowledge.removeTag(space.id, tag)}
					/>
				{/if}
			{/each}
			<span class="add">
				<TextField
					bind:value={adding}
					aria-label={`Add tags to ${space.name}'s list`}
					placeholder="add…"
					onblur={add}
					onkeydown={leaveOnEnter}
				/>
			</span>
		</div>
		<p class="explain">
			<Info size={14} />
			<span
				>A document gets a tag from its source (labels), from you, or from the
				summary model, which picks from this list for each document on its own.
				Changing the list never retags documents already here; Tag again drops
				the model's tags and lets it pick anew.</span
			>
		</p>
	</div>
	<div class="card switch">
		<span class="text">
			<span class="name">Suggest new tags</span>
			<span class="note"
				>Off by default. Only tags the model gives 3 or more documents show
				here.</span
			>
		</span>
		<Switch
			checked={space.settings.suggestTags}
			label="Suggest new tags"
			onchange={(on) =>
				void knowledge.updateSpace(space.id, { suggestTags: on })}
		/>
	</div>
	{#if suggested.length > 0}
		<div class="card">
			<div class="row bar">
				<Checkbox
					checked={chosen.length === suggested.length}
					indeterminate={chosen.length > 0 && chosen.length < suggested.length}
					label="Select every suggested tag"
					onchange={(on) => {
						if (on) for (const tag of suggested) ticked.add(tag);
						else ticked.clear();
					}}
				/>
				<span class="grow"
					>{chosen.length > 0
						? `${chosen.length} selected`
						: `${suggested.length} suggested`}</span
				>
				<Button
					onclick={() => settle(true, chosen.length > 0 ? chosen : suggested)}
					>Accept {chosen.length > 0 ? chosen.length : "all"}</Button
				>
				<Button
					onclick={() => settle(false, chosen.length > 0 ? chosen : suggested)}
					>Dismiss {chosen.length > 0 ? chosen.length : "all"}</Button
				>
			</div>
			{#each knowledge.suggestions as { value: tag, documents } (tag)}
				<label class="row">
					<Checkbox
						checked={ticked.has(tag)}
						label={`Select ${tag}`}
						onchange={(on) => {
							if (on) ticked.add(tag);
							else ticked.delete(tag);
						}}
					/>
					<span class="grow">{tag}</span>
					<span class="n">{count(documents, "doc", "docs")}</span>
				</label>
			{/each}
		</div>
		<p class="note">
			Accepting adds a tag to the list and to the documents it was suggested
			for, nowhere else.
		</p>
	{/if}
</SettingsBlock>

<style>
.card {
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.chips {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: var(--spacing-3);
}
.add,
.rename {
	width: var(--spacing-short-field);
}
.explain {
	display: flex;
	gap: var(--spacing-2);
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.explain :global(svg) {
	flex: none;
	margin-top: var(--spacing-0_5);
}
.switch,
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	padding: var(--spacing-2_5) var(--spacing-3);
}
.row + .row {
	border-top: 1px solid var(--color-border);
}
label.row {
	cursor: pointer;
}
label.row:hover {
	background: var(--color-hover);
}
.text,
.grow {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	font-size: var(--text-sm);
}
.note,
.n {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.n {
	font-variant-numeric: tabular-nums;
}
</style>
