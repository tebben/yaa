<script lang="ts">
import { Trash } from "@lucide/svelte";
import { FACT_MAX_LENGTH, type Fact } from "@yaa/contracts/kb";
import { Button, IconButton, Select, TextArea, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import FactTargets from "./FactTargets.svelte";
import Field from "./Field.svelte";
import { createFactDraft } from "./fact-draft.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import ViewHead from "./ViewHead.svelte";

// A fact, edited in place: its words, its space, when to review it and what
// it applies to. A new one starts in Work.
let {
	knowledge,
	keys,
	fact,
}: { knowledge: Knowledge; keys: SectionKeys; fact: Fact | undefined } =
	$props();

const draft = untrack(() => createFactDraft(knowledge, fact));
const { fields } = draft;
</script>

<form
	class="editor"
	onsubmit={(event) => {
		event.preventDefault();
		void draft.save();
	}}
>
	<ViewHead title={fact === undefined ? "New fact" : fact.title}>
		{#snippet actions()}
			{#if fact !== undefined}
				<IconButton
					icon={Trash}
					label="Delete the fact"
					shortcut={keys.keys("knowledge.delete")}
					onclick={() => {
						void knowledge.deleteFact(fact.id);
						knowledge.edit(undefined);
					}}
				/>
			{/if}
		{/snippet}
	</ViewHead>
	<div class="fields">
		<Field label="Title"
			><TextField
				bind:value={fields.title}
				aria-label="Title"
				{@attach keys.factTitle}
			/></Field
		>
		<Field
			label="Fact"
			detail={`${fields.body.length.toLocaleString("en")} / ${FACT_MAX_LENGTH.toLocaleString("en")}`}
		>
			<TextArea
				bind:value={fields.body}
				aria-label="Fact"
				placeholder="What an agent must know, in Markdown."
			/>
		</Field>
		<div class="pair">
			<Field label="Space"
				><Select
					value={fields.space}
					options={knowledge.spaceOptions}
					label="Space"
					onchange={(space) => {
						fields.space = space;
					}}
				/></Field
			>
			<Field label="Review on"
				><TextField
					bind:value={fields.reviewAt}
					aria-label="Review on"
					placeholder="yyyy-mm-dd"
				/></Field
			>
		</div>
		<FactTargets
			projects={knowledge.projects}
			bind:chosen={fields.projects}
			bind:paths={fields.paths}
			bind:keywords={fields.keywords}
		/>
		<Field label="Tags"
			><TextField
				bind:value={fields.tags}
				aria-label="Tags"
				placeholder="cloud, rules"
			/></Field
		>
		{#if fact !== undefined}
			<p class="note">
				Written by {fact.author === "user" ? "you" : fact.author}.
			</p>
		{/if}
		{#if draft.problem !== undefined}
			<p class="problem" role="alert">{draft.problem}</p>
		{/if}
		<div class="buttons">
			<Button type="submit" variant="primary"
				>{fact === undefined ? "Add fact" : "Save"}</Button
			>
			<Button onclick={() => knowledge.edit(undefined)}>Cancel</Button>
		</div>
	</div>
</form>

<style>
.editor {
	display: flex;
	flex-direction: column;
	min-height: 0;
	height: 100%;
}
.fields {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-4);
	overflow-y: auto;
}
.pair {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: var(--spacing-3);
}
.note,
.problem {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.problem {
	color: var(--color-state-error);
}
.buttons {
	display: flex;
	gap: var(--spacing-2);
}
</style>
