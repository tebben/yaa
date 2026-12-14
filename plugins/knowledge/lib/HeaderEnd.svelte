<script lang="ts">
import { Ellipsis, Eye, Lock } from "@lucide/svelte";
import { Menu } from "@yaa/ui";
import { accessLabel } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// The open space's Access chip, which opens its settings, and its menu.
let { knowledge }: { knowledge: Knowledge } = $props();

const spaceId = $derived(
	knowledge.place.kind === "space" || knowledge.place.kind === "settings"
		? knowledge.place.space
		: undefined,
);
const space = $derived(
	spaceId === undefined ? undefined : knowledge.spaceOf(spaceId),
);
let open = $state(false);
</script>

{#if space !== undefined}
	<button
		type="button"
		class="access"
		onclick={() => knowledge.openSettings(space.id)}
	>
		{#if space.privacy === "local"}
			<Lock size={12} />
		{:else}
			<Eye size={12} />
		{/if}
		Access: {accessLabel(space, knowledge.readers)}
	</button>
	<Menu
		icon={Ellipsis}
		label={`${space.name} menu`}
		items={[{ value: "settings", label: "Settings" }]}
		value=""
		{open}
		onopenchange={(next) => {
			open = next;
		}}
		onselect={() => knowledge.openSettings(space.id)}
		side="bottom"
		align="end"
	/>
{/if}

<style>
.access {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-row);
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.access:hover {
	border-color: var(--color-border-strong);
	color: var(--color-text);
}
</style>
