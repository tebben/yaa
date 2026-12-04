<script lang="ts">
import Gauge from "@lucide/svelte/icons/gauge";
import Route from "@lucide/svelte/icons/route";
import Shield from "@lucide/svelte/icons/shield";
import { Menu } from "@yaa/ui";
import type {
	ChatPanelController,
	PickerCategory,
} from "./chat-panel.svelte.ts";
import { pickerButtons } from "./picker-buttons.ts";

// A menu button for each option the agent reports, with the effort in the
// model's. Values and keys are in the tooltip. In a narrow composer the
// buttons with an icon show it alone.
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

const hint = ({
	name,
	label,
	category,
}: ChatPanelController["pickers"][number]): string => {
	const key = keys(looks[category].command);
	const said = `${name}: ${label}`;
	return key === undefined ? said : `${said} (${key})`;
};
</script>

{#each pickerButtons(pickers) as { picker, effort } (picker.category)}
	<Menu
		icon={looks[picker.category].icon}
		text={effort ? `${picker.label} · ${effort.label}` : picker.label}
		collapses={looks[picker.category].icon !== undefined}
		label={picker.name}
		title={effort ? `${hint(picker)}, ${hint(effort)}` : hint(picker)}
		items={picker.items}
		value={picker.value}
		heading={effort && picker.name}
		more={effort && [
			{
				heading: effort.name,
				items: effort.items,
				value: effort.value,
				onselect: (value) => onselect(effort.category, value),
				focused: effort.open,
			},
		]}
		open={picker.open || effort?.open === true}
		onopenchange={(open) => {
			onmenu(picker.category, open);
			// Closing it also closes it where the effort's key opened it.
			if (effort && !open) onmenu(effort.category, false);
		}}
		onselect={(value) => onselect(picker.category, value)}
		{restoreFocus}
	/>
{/each}
