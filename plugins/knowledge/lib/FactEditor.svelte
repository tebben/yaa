<script lang="ts">
import { FACT_MAX_LENGTH, type Fact } from "@yaa/contracts/kb";
import { Select, TextArea, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import FactActions from "./FactActions.svelte";
import FactTargets from "./FactTargets.svelte";
import Field from "./Field.svelte";
import { createFactDraft } from "./fact-draft.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A fact, edited in place: its words, its space, when to review it and what
// it applies to. A new one starts in `space`. In its title or text, Ctrl
// Enter saves and Escape cancels.
let {
	knowledge,
	keys,
	fact,
	space,
	onclose,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	fact: Fact | undefined;
	space: string;
	onclose: () => void;
} = $props();

const draft = untrack(() => createFactDraft(knowledge, fact, space, onclose));
const { fields } = draft;
</script>

<form
	class="editor"
	onsubmit={(event) => {
		event.preventDefault();
		void draft.save();
	}}
>
	<div class="fields">
		<Field label="Title"
			><TextField
				bind:value={fields.title}
				aria-label="Title"
				onkeydown={draft.keys}
				{@attach (field) => field.focus()}
			/></Field
		>
		<Field
			label="Fact"
			detail={`${fields.body.length.toLocaleString("en")} / ${FACT_MAX_LENGTH.toLocaleString("en")}`}
		>
			<TextArea
				bind:value={fields.body}
				aria-label="Fact"
				onkeydown={draft.keys}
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
		<FactActions {knowledge} {keys} {fact} {onclose} />
	</div>
</form>

<style>
.fields {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-3_5) var(--spacing-3_5) var(--spacing-3);
	background: var(--color-raised);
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
</style>
