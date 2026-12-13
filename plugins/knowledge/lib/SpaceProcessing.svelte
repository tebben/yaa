<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Select, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import {
	EXPIRY_OPTIONS,
	expiryDays,
	expiryValue,
	parseTags,
} from "../format.ts";
import { leaveOnEnter } from "./document-fields.svelte.ts";
import EngineSelect from "./EngineSelect.svelte";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import SuggestedTags from "./SuggestedTags.svelte";

// What processes a space's documents: what reads its scans, what
// summarises it, the tags its documents may get and those suggested, and
// how long it keeps what was added by hand.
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
		<EngineSelect {knowledge} {space} purpose="ocr" />
	</div>
	<div class="row">
		<span class="text">
			<span class="name">Summarise documents</span>
			<span class="note"
				>Writes each title, summary and language, and picks tags. Off keeps the
				simple rules.</span
			>
		</span>
		<EngineSelect {knowledge} {space} purpose="text" />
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
	<SuggestedTags {knowledge} {space} />
	<div class="row">
		<span class="text">
			<span class="name">Keep documents</span>
			<span class="note"
				>Files and text added by hand. A folder keeps its own as long as you
				follow it.</span
			>
		</span>
		<Select
			value={expiryValue(space.settings.expiryDays)}
			options={EXPIRY_OPTIONS}
			label={`How long ${space.name} keeps documents added by hand`}
			onchange={(value) =>
				void knowledge.updateSpace(space.id, { expiryDays: expiryDays(value) })}
		/>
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
