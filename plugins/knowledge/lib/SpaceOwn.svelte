<script lang="ts">
import { Trash2 } from "@lucide/svelte";
import { type Space, spaceIcon as spaceIcons } from "@yaa/contracts/kb";
import { Button, Kbd, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import { count } from "../format.ts";
import { leaveOnEnter } from "./document-fields.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingsBlock from "./SettingsBlock.svelte";
import Sheet from "./Sheet.svelte";
import { SPACE_ICONS } from "./space-icon.ts";

// A space of the user's: its name and icon, and deleting it with all it
// holds once its name is typed. yaa keeps the others: a project's space goes
// with its project.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

// The name as typed, until it is saved.
let name = $state(untrack(() => space.name));
let deleting = $state(false);
let typed = $state("");
const sources = $derived(
	knowledge.sources.filter((source) => source.space === space.id).length,
);
const saveName = () => {
	const next = name.trim();
	if (next !== "" && next !== space.name)
		void knowledge.updateSpace(space.id, { name: next });
};
const remove = () => {
	if (typed.trim() !== space.name) return;
	deleting = false;
	void knowledge.deleteSpace(space.id);
};
</script>

<SettingsBlock title="This space">
	<div class="card">
		{#if space.kind === "user"}
			<div class="row">
				<span class="label">Name</span>
				<span class="field">
					<TextField
						bind:value={name}
						aria-label="Name"
						onblur={saveName}
						onkeydown={leaveOnEnter}
					/>
				</span>
			</div>
			<div class="row">
				<span class="label">Icon</span>
				<fieldset class="icons" aria-label="Icon">
					{#each spaceIcons.options as value (value)}
						{@const Icon = SPACE_ICONS[value]}
						<button
							type="button"
							aria-pressed={space.icon === value}
							aria-label={value}
							class="icon"
							class:chosen={space.icon === value}
							onclick={() =>
								void knowledge.updateSpace(space.id, { icon: value })}
						>
							<Icon size={14} />
						</button>
					{/each}
				</fieldset>
			</div>
			<div class="row">
				<span class="text">
					<span>Delete {space.name}</span>
					<span class="note"
						>Removes its {count(space.documents, "document", "documents")},
						{count(space.facts, "fact", "facts")} and
						{count(sources, "source", "sources")}; you type its name to
						confirm.</span
					>
				</span>
				<span class="danger">
					<Button
						onclick={() => {
							deleting = true;
							typed = "";
						}}
						><Trash2 size={14} /> Delete…</Button
					>
				</span>
			</div>
		{:else}
			<p class="row note">
				yaa keeps this space:
				{space.kind === "project"
					? "it goes only with its project"
					: space.kind === "bot"
						? "it goes with its bot"
						: "it goes with its plugin"}.
			</p>
		{/if}
	</div>
</SettingsBlock>
{#if deleting}
	<Sheet
		icon={Trash2}
		title={`Delete ${space.name}`}
		description={`Its ${count(space.documents, "document", "documents")}, facts and sources go for good. The files a folder source read stay where they are.`}
		onclose={() => {
			deleting = false;
		}}
		onsubmit={remove}
	>
		<label class="confirm">
			<span>Type <strong>{space.name}</strong> to confirm</span>
			<TextField bind:value={typed} aria-label="The space's name" />
		</label>
		{#snippet actions()}
			<Button
				variant="ghost"
				onclick={() => {
					deleting = false;
				}}
				>Cancel</Button
			>
			<Button
				variant="primary"
				disabled={typed.trim() !== space.name}
				onclick={remove}
				>Delete {space.name}</Button
			>
			<Kbd keys={["Ctrl", "Enter"]} />
		{/snippet}
	</Sheet>
{/if}

<style>
.card {
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3);
	font-size: var(--text-sm);
}
.row + .row {
	border-top: 1px solid var(--color-border);
}
.label {
	flex: none;
	width: var(--spacing-kbd);
	min-width: max-content;
	color: var(--color-text-soft);
}
.field {
	flex: 1;
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-0_5);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.icons {
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1);
}
.icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border: 1px solid transparent;
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
}
.icon:hover {
	background: var(--color-hover);
}
.icon.chosen {
	border-color: var(--color-accent);
	color: var(--color-text);
}
.danger :global(button) {
	color: var(--color-state-error);
}
.confirm {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	font-size: var(--text-sm);
}
</style>
