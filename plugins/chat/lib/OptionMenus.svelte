<script lang="ts">
import Gauge from "@lucide/svelte/icons/gauge";
import Route from "@lucide/svelte/icons/route";
import Shield from "@lucide/svelte/icons/shield";
import { Menu } from "@yaa/ui";
import type {
	ChatPanelController,
	PickerCategory,
} from "./chat-panel.svelte.ts";

// A menu button for each option the agent reports. Its key is in the tooltip.
let {
	pickers,
	keys,
	onmenu,
	onselect,
	restoreFocus,
}: {
	pickers: ChatPanelController["pickers"];
	// A command's first key.
	keys: (command: string) => string | undefined;
	onmenu: (category: PickerCategory, open: boolean) => void;
	onselect: (category: PickerCategory, value: string) => void;
	restoreFocus: () => void;
} = $props();

const looks = {
	permissions: { icon: Shield, command: "chat.permissions" },
	mode: { icon: Route, command: "chat.mode" },
	model: { icon: undefined, command: "chat.model" },
	thought_level: { icon: Gauge, command: "chat.effort" },
} as const;

const hint = (name: string, command: string) => {
	const key = keys(command);
	return key === undefined ? name : `${name} (${key})`;
};
</script>

{#each pickers as picker (picker.category)}
	{@const { icon, command } = looks[picker.category]}
	<Menu
		{icon}
		text={picker.label}
		label={picker.name}
		title={hint(picker.name, command)}
		items={picker.items}
		value={picker.value}
		open={picker.open}
		onopenchange={(open) => onmenu(picker.category, open)}
		onselect={(value) => onselect(picker.category, value)}
		{restoreFocus}
	/>
{/each}
