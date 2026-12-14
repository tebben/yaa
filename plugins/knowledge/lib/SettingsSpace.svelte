<script lang="ts">
import { type Space, spaceIcon as spaceIcons } from "@yaa/contracts/kb";
import { Menu, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import HomeGroup from "./HomeGroup.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import { leaveOnEnter } from "./leave-on-enter.svelte.ts";
import { SPACE_ICONS, spaceIcon } from "./space-icon.ts";

// A space's name and icon; yaa names the spaces it keeps, such as a
// project's.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

let name = $state(untrack(() => space.name));
let picking = $state(false);
const Icon = $derived(spaceIcon(space));
const own = $derived(space.kind === "user");
</script>

<HomeGroup title="Space">
	<div class="row">
		<span class="icon"><Icon size={14} /></span>
		{#if own}
			<span class="name">
				<TextField
					bind:value={name}
					aria-label="Name"
					onkeydown={leaveOnEnter}
					onblur={() => {
						const next = name.trim();
						if (next !== "" && next !== space.name)
							void knowledge.updateSpace(space.id, { name: next });
					}}
				/>
			</span>
			<span class="grow"></span>
			<Menu
				look="button"
				text="Icon…"
				chevron={false}
				label="Icon"
				items={spaceIcons.options.map((value) => ({
					value,
					label: value,
					icon: SPACE_ICONS[value],
				}))}
				value={space.icon ?? ""}
				open={picking}
				onopenchange={(next) => {
					picking = next;
				}}
				onselect={(value) => {
					const icon = spaceIcons.options.find((one) => one === value);
					if (icon !== undefined)
						void knowledge.updateSpace(space.id, { icon });
				}}
				side="bottom"
				align="end"
			/>
		{:else}
			<span class="locked">{space.name}</span>
		{/if}
	</div>
</HomeGroup>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	padding: var(--spacing-2_5) var(--spacing-3);
}
.icon {
	display: grid;
	flex: none;
	place-items: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
.name {
	flex: 1;
	max-width: calc(var(--spacing-panel-min) + var(--spacing-4_5) * 3);
}
.grow {
	flex: 1;
}
.locked {
	font-size: var(--text-sm);
}
</style>
