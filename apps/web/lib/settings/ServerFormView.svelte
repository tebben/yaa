<script lang="ts">
import CircleAlert from "@lucide/svelte/icons/circle-alert";
import CircleCheck from "@lucide/svelte/icons/circle-check";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Button, Icon, Switch, TextField } from "@yaa/ui";
import type { ServerForm } from "./server-form.svelte.ts";

// The fields of a model server, with what its address answers under them,
// and Save; Remove and Cancel where given.
let {
	form,
	onremove,
	oncancel,
}: {
	form: ServerForm;
	onremove?: () => void;
	oncancel?: () => void;
} = $props();

const id = $props.id();
</script>

<form
	class="flex flex-col gap-2"
	onsubmit={(event) => {
		event.preventDefault();
		void form.save();
	}}
>
	<div
		class="grid grid-cols-[var(--spacing-form-label)_minmax(0,var(--spacing-field))] items-center gap-x-3 gap-y-2"
	>
		<label class="text-text-muted" for="{id}-url">Address</label>
		<TextField
			id="{id}-url"
			value={form.url}
			placeholder="localhost:11434"
			spellcheck={false}
			oninput={(event) => (form.url = event.currentTarget.value)}
		/>
		<label class="text-text-muted" for="{id}-name">Name</label>
		<TextField
			id="{id}-name"
			value={form.name}
			placeholder={form.placeholderName}
			oninput={(event) => (form.name = event.currentTarget.value)}
		/>
		<label class="text-text-muted" for="{id}-key">API key</label>
		<div class="flex items-center gap-2">
			<TextField
				id="{id}-key"
				type="password"
				value={form.key}
				placeholder={form.hasKey ? "Kept in the keyring" : "None"}
				autocomplete="off"
				oninput={(event) => (form.key = event.currentTarget.value)}
			/>
			{#if form.hasKey}
				<Button variant="ghost" onclick={form.dropKey}>Remove key</Button>
			{/if}
		</div>
		<span class="text-text-muted">Private spaces</span>
		<Switch
			label="Private spaces"
			checked={form.local || form.privateSpaces}
			disabled={form.local}
			onchange={(checked) => (form.privateSpaces = checked)}
		/>
	</div>
	{#if form.probing}
		<p class="flex items-center gap-1.5 text-text-muted">
			<Icon icon={LoaderCircle} spin class="size-3.5" />Checking
		</p>
	{:else if form.answer !== undefined}
		{@const answer = form.answer}
		{#if "problem" in answer}
			<p class="flex items-center gap-1.5 text-state-error select-text">
				<Icon icon={CircleAlert} class="size-3.5" />{answer.problem}
			</p>
		{:else if answer.report.state === "online"}
			<p class="flex items-center gap-1.5 text-state-done">
				<Icon icon={CircleCheck} class="size-3.5" />
				<span class="font-mono text-xs">{answer.url}</span>
				· {answer.report.models.length}
				{answer.report.models.length === 1 ? "model" : "models"}
			</p>
		{:else}
			<p class="flex items-center gap-1.5 text-state-attention select-text">
				<Icon icon={CircleAlert} class="size-3.5" />{answer.report.problem}
			</p>
		{/if}
	{/if}
	{#if form.problem !== undefined}
		<p class="text-state-error select-text">{form.problem}</p>
	{/if}
	<div class="flex gap-2 pt-1">
		<Button type="submit" variant="primary" disabled={!form.canSave}
			>Save</Button
		>
		{#if oncancel !== undefined}
			<Button onclick={oncancel}>Cancel</Button>
		{/if}
		{#if onremove !== undefined}
			<Button variant="ghost" onclick={onremove}>Remove server</Button>
		{/if}
	</div>
</form>
