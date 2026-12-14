<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { Button, Select, Switch } from "@yaa/ui";
import { EXPIRY_OPTIONS, expiryDays, expiryValue } from "../format.ts";
import EngineSelect from "./EngineSelect.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingsBlock from "./SettingsBlock.svelte";

// What processes a space's documents: what reads its scans, what
// summarises and tags them, whether it suggests new tags, tagging again,
// and how long it keeps what was added by hand. Tags live on documents
// only: the model picks from those the space's documents already have.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<SettingsBlock title="Processing"
	><div class="card">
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
					>Writes each title, summary and language, and gives a document the
					tags other documents here already have, where they fit. Off keeps the
					simple rules, which give no tags.</span
				>
			</span>
			<EngineSelect {knowledge} {space} purpose="text" />
		</div>
		<div class="row">
			<span class="text">
				<span class="name">Suggest new tags</span>
				<span class="note"
					>The model may propose a tag no document has yet. One it proposes for
					3 or more documents shows on the Overview, for you to add.</span
				>
			</span>
			<Switch
				checked={space.settings.suggestTags}
				label="Suggest new tags"
				onchange={(on) =>
					void knowledge.updateSpace(space.id, { suggestTags: on })}
			/>
		</div>
		<div class="row">
			<span class="text">
				<span class="name">Tag again</span>
				<span class="note"
					>Takes off the tags the model gave, and those from before yaa kept
					where tags came from; yours and your sources' stay. The model then
					tags each document anew.</span
				>
			</span>
			<Button onclick={() => void knowledge.resetTags(space.id)}
				>Tag again</Button
			>
		</div>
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
					void knowledge.updateSpace(space.id, {
						expiryDays: expiryDays(value),
					})}
			/>
		</div>
	</div></SettingsBlock
>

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
.card {
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.row + .row {
	border-top: 1px solid var(--color-border);
}
</style>
