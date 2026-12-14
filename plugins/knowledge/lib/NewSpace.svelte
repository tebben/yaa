<script lang="ts">
import { FolderPlus } from "@lucide/svelte";
import {
	type SpaceIcon,
	type SpacePrivacy,
	spaceIcon as spaceIcons,
} from "@yaa/contracts/kb";
import { Button, Kbd, TextField } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import PrivacyChoice from "./PrivacyChoice.svelte";
import Sheet from "./Sheet.svelte";
import { SPACE_ICONS } from "./space-icon.ts";

// Makes a space of the user's own: its name, its icon, and who reads it.
// Which readers do is ticked later, in the space's settings.
let { knowledge, onclose }: { knowledge: Knowledge; onclose: () => void } =
	$props();

let name = $state("");
let icon = $state<SpaceIcon>("folder");
let privacy = $state<SpacePrivacy>("local");
const icons = spaceIcons.options.map((value) => ({
	value,
	Icon: SPACE_ICONS[value],
}));
const ready = $derived(name.trim() !== "");
const create = () => {
	if (!ready) return;
	onclose();
	void knowledge.createSpace({ name: name.trim(), icon, privacy });
};
// After the dialog opens, which would focus its first button: the sheet's
// attachment runs after this one.
const focus = (element: HTMLInputElement) => {
	queueMicrotask(() => element.focus());
};
</script>

<Sheet
	icon={FolderPlus}
	title="New space"
	description="A space keeps documents and facts together, such as your company's rules or a hobby. You choose who reads it."
	{onclose}
	onsubmit={create}
>
	<label class="field">
		<span class="label">Name</span>
		<TextField bind:value={name} placeholder="Company" {@attach focus} />
	</label>
	<div class="field">
		<span class="label">Icon</span>
		<fieldset class="icons" aria-label="Icon">
			{#each icons as { value, Icon } (value)}
				<button
					type="button"
					aria-pressed={icon === value}
					aria-label={value}
					class="icon"
					class:chosen={icon === value}
					onclick={() => {
						icon = value;
					}}
				>
					<Icon size={16} />
				</button>
			{/each}
		</fieldset>
	</div>
	<div class="field">
		<span class="label">Who reads it</span>
		<PrivacyChoice
			value={privacy}
			name={name.trim() || "it"}
			onchange={(next) => {
				privacy = next;
			}}
		/>
	</div>
	{#snippet note()}
		You can rename or delete it later in its settings.
	{/snippet}
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button variant="primary" disabled={!ready} onclick={create}
			>Create space</Button
		>
		<Kbd keys={["Ctrl", "Enter"]} />
	{/snippet}
</Sheet>

<style>
.field {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
}
.label {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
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
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
}
.icon:hover {
	background: var(--color-hover);
	color: var(--color-text);
}
.icon.chosen {
	border-color: var(--color-accent);
	background: var(--color-selection);
	color: var(--color-text);
}
</style>
