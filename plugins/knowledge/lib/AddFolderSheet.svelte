<script lang="ts">
import { Cloud, FolderSync } from "@lucide/svelte";
import { Button, Kbd, Segmented, Switch, TextField } from "@yaa/ui";
import { tick, untrack } from "svelte";
import { count, folderSubmitText } from "../format.ts";
import { scanText } from "../table.ts";
import Choices from "./Choices.svelte";
import FormRow from "./FormRow.svelte";
import {
	createFolderDraft,
	type FolderSheetFor,
} from "./folder-draft.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import Sheet from "./Sheet.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// Adds a folder, or a drive's folder, to a space, kept in sync or read
// once, after showing what it holds, which files no extractor reads and
// which wait to stay unchanged; or edits one followed. After ingest keeps
// each file, moves it or puts it in the drive's trash, which asks twice.
let {
	knowledge,
	keys,
	space,
	of,
	onclose,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	space: string;
	of: FolderSheetFor;
	onclose: () => void;
} = $props();

const draft = untrack(() => createFolderDraft(knowledge, of));
$effect(() => () => draft.dispose());
const drive = $derived(knowledge.drives.find(({ id }) => id === draft.drive));
const driveTitle = $derived(drive?.title ?? "Drive");
const title = $derived(
	draft.drive === undefined
		? draft.editing
			? "Edit folder"
			: "Add folder"
		: `${draft.editing ? "Edit" : "Add"} ${driveTitle} folder`,
);
const submit = () => {
	if (draft.submit(space)) onclose();
};
// The sheet hides while the palette picks a drive's folder; the draft stays.
let picking = $state(false);
const choose = async (field: "path" | "moveTo") => {
	if (draft.drive === undefined) {
		void draft.chooseHere(field);
		return;
	}
	const folders = await draft.driveFolders();
	if (folders === undefined) return;
	picking = true;
	// The palette takes the keys once the sheet's dialog is gone.
	await tick();
	keys.pickDriveFolder(
		folders,
		(folder) => {
			if (field === "path") draft.path = folder;
			else draft.moveTo = folder;
		},
		() => (picking = false),
	);
};
const MODES = $derived([
	{
		value: "watch",
		title: "Sync",
		text:
			draft.after === "keep"
				? "Adds new and changed files, removes deleted ones"
				: "Adds new and changed files",
	},
	{ value: "once", title: "One-time import", text: "Only the files there now" },
]);
const AFTER = $derived([
	{ value: "keep", label: "Keep" },
	{ value: "move", label: "Move" },
	...(draft.drive === undefined ? [] : [{ value: "trash", label: "Trash" }]),
]);
const UNCHANGED = [
	{ value: "10", label: "10 min" },
	{ value: "60", label: "1 hour" },
	{ value: "1440", label: "1 day" },
];
</script>

{#if !picking}
	<Sheet
		icon={draft.drive === undefined ? FolderSync : Cloud}
		{title}
		{onclose}
		onsubmit={submit}
	>
		<div class="form">
			<FormRow label={draft.drive === undefined ? "Folder" : "Drive folder"}>
				<TextField
					bind:value={() => draft.path, (next) => (draft.path = next)}
					aria-label={draft.drive === undefined ? "Folder" : "Drive folder"}
					placeholder="Choose a folder"
				/>
				<Button onclick={() => void choose("path")}>Choose…</Button>
			</FormRow>
			{#if !draft.editing}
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
			{/if}
			<FormRow label="After ingest" top>
				<div class="after">
					<Segmented
						label="After ingest"
						options={AFTER}
						value={draft.after}
						onchange={(value) => {
							draft.after =
								value === "move"
									? "move"
									: value === "trash"
										? "trash"
										: "keep";
						}}
					/>
					{#if draft.after === "move"}
						<div class="move">
							<span class="to">Move to</span>
							<TextField
								bind:value={() => draft.moveTo, (next) => (draft.moveTo = next)}
								aria-label="Move to"
								placeholder="Choose a folder"
							/>
							<Button onclick={() => void choose("moveTo")}>Choose…</Button>
						</div>
					{:else if draft.after === "trash"}
						<span class="to">To {driveTitle} trash</span>
					{/if}
				</div>
			</FormRow>
			{#if draft.after !== "keep"}
				<FormRow label="Unchanged for">
					<span>
						<Segmented
							label="Unchanged for"
							options={UNCHANGED}
							value={String(draft.unchangedFor)}
							onchange={(value) => {
								draft.unchangedFor = Number(value);
							}}
						/>
					</span>
				</FormRow>
			{/if}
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
									: ""}{draft.scan.waiting.length > 0
									? ` · ${draft.scan.waiting.length} waiting: ${draft.scan.waiting.join(", ")}`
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
				variant={draft.after === "trash" ? "danger" : "primary"}
				disabled={!draft.ready}
				onclick={submit}
				>{folderSubmitText({
					scan: draft.scan,
					after: draft.after,
					armed: draft.armed,
					editing: draft.editing,
				})}</Button
			>
			<Kbd keys={["Ctrl", "Enter"]} />
		{/snippet}
	</Sheet>
{/if}

<style>
.form {
	display: flex;
	flex-direction: column;
}
.after {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	align-items: flex-start;
}
.move {
	display: flex;
	align-items: center;
	align-self: stretch;
	gap: var(--spacing-2);
}
.move > :global(:nth-child(2)) {
	flex: 1;
}
.to {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	white-space: nowrap;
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
