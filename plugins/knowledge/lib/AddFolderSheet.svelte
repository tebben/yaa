<script lang="ts">
import { FolderSync } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button, Switch, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import { count } from "../format.ts";
import { scanText } from "../table.ts";
import Choices from "./Choices.svelte";
import FormRow from "./FormRow.svelte";
import { createFolderDraft } from "./folder-draft.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import Sheet from "./Sheet.svelte";

// Adds a folder to a space, kept in sync or read once, after showing what
// it holds and which files no extractor reads.
let {
	knowledge,
	space,
	onclose,
}: { knowledge: Knowledge; space: Space; onclose: () => void } = $props();

const draft = untrack(() => createFolderDraft(knowledge));
$effect(() => () => draft.dispose());
const add = () => {
	if (draft.add(space.id)) onclose();
};
const MODES = [
	{
		value: "watch",
		title: "Sync",
		text: "Adds new and changed files, removes deleted ones",
	},
	{ value: "once", title: "One-time import", text: "Only the files there now" },
];
</script>

<Sheet icon={FolderSync} title="Add folder" {onclose} onsubmit={add}>
	<div class="form">
		<FormRow label="Folder">
			<TextField
				bind:value={() => draft.path, (next) => (draft.path = next)}
				aria-label="Folder"
				placeholder="~/Documents/handbooks"
			/>
			<Button onclick={() => void draft.choose()}>Choose…</Button>
		</FormRow>
		<FormRow label="Mode" top>
			<Choices
				label="Mode"
				row
				options={MODES}
				value={draft.mode}
				onchange={(value) => {
					draft.mode = value === "once" ? "once" : "watch";
				}}
			/>
		</FormRow>
		<FormRow label="Subfolders">
			<span class="switch">
				<Switch
					checked={draft.subfolders}
					label="Include subfolders"
					onchange={(checked) => {
						draft.subfolders = checked;
					}}
				/>
				Include
			</span>
		</FormRow>
		{#if draft.scan !== undefined || draft.problem !== undefined}
			<FormRow label="Found" top>
				<div class="found">
					{#if draft.problem !== undefined}
						<span class="problem">{draft.problem}</span>
					{:else if draft.scan !== undefined}
						<span
							><b>{count(draft.scan.files, "file", "files")}</b>{draft.scan
								.files > 0
								? ` · ${scanText(draft.scan)}`
								: ""}</span
						>
						{#if draft.scan.skipped.length > 0}
							<span class="skipped"
								>Skipped (unsupported): {draft.scan.skipped.join(", ")}</span
							>
						{/if}
					{/if}
				</div>
			</FormRow>
		{/if}
	</div>
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button
			variant="primary"
			disabled={draft.scan === undefined || draft.scan.files === 0}
			onclick={add}
			>{draft.scan === undefined
				? "Add files"
				: `Add ${count(draft.scan.files, "file", "files")}`}</Button
		>
	{/snippet}
</Sheet>

<style>
.form {
	display: flex;
	flex-direction: column;
}
.switch {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	color: var(--color-text-soft);
}
.found {
	display: flex;
	flex-direction: column;
	padding: var(--spacing-2_5) var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}
b {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
.skipped {
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
}
</style>
