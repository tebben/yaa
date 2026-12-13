<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Select, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import { engineOptions, parseTags } from "../format.ts";
import { leaveOnEnter } from "./document-fields.svelte.ts";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// What processes a space's documents: the model that reads its scans, the
// one that summarises it, and the tags its documents may get.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

let vocabulary = $state(untrack(() => space.settings.vocabulary.join(", ")));
const saveVocabulary = () => {
	const tags = parseTags(vocabulary);
	if (tags.join() !== space.settings.vocabulary.join())
		void knowledge.updateSpace(space.id, { vocabulary: tags });
};
</script>

<Group title="Processing">
	<div class="row">
		<span class="text">
			<span class="name">Read scans and photos</span>
			<span class="note">Pages without text wait while this is off.</span>
		</span>
		<Select
			value={space.settings.ocr}
			options={engineOptions(knowledge.models, "ocr")}
			label="Model that reads scans and photos"
			onchange={(ocr) => void knowledge.updateSpace(space.id, { ocr })}
		/>
	</div>
	<div class="row">
		<span class="text">
			<span class="name">Summarise documents</span>
			<span class="note"
				>Writes each title, summary and language, and picks tags. Off keeps the
				simple rules.</span
			>
		</span>
		<Select
			value={space.settings.summary}
			options={engineOptions(knowledge.models, "text")}
			label="Model that summarises documents"
			onchange={(summary) => void knowledge.updateSpace(space.id, { summary })}
		/>
	</div>
	<div class="row">
		<span class="text">
			<span class="name">Tags</span>
			<span class="note"
				>The tags documents here may get, given when a title, heading or summary
				names one.</span
			>
		</span>
		<span class="field">
			<TextField
				bind:value={vocabulary}
				aria-label="Tags documents here may get"
				placeholder="invoice, contract, onboarding"
				onblur={saveVocabulary}
				onkeydown={leaveOnEnter}
			/>
		</span>
	</div>
</Group>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3_5);
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}
.name {
	color: var(--color-text);
}
.note {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.field {
	width: var(--spacing-field);
}
</style>
