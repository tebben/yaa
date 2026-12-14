<script lang="ts">
import type { MenuItem } from "@yaa/ui";
import { Menu } from "@yaa/ui";

// A filter chip: its menu ticks values on and off; while some are on it is
// lit and says them, "Status: Failed".
let {
	label,
	items,
	picked,
	ontoggle,
}: {
	label: string;
	items: readonly MenuItem[];
	picked: readonly string[];
	ontoggle: (value: string) => void;
} = $props();

let open = $state(false);
const text = $derived(
	picked.length === 0
		? label
		: picked.length === 1
			? `${label}: ${items.find((item) => item.value === picked[0])?.label ?? picked[0]}`
			: `${label}: ${picked.length}`,
);
</script>

<Menu
	{text}
	look="chip"
	pressed={picked.length > 0}
	label={`Filter by ${label.toLowerCase()}`}
	items={items.map((item) => ({
		...item,
		label: picked.includes(item.value) ? `✓ ${item.label}` : item.label,
	}))}
	value=""
	empty="None here"
	{open}
	onopenchange={(next) => {
		open = next;
	}}
	onselect={ontoggle}
	side="bottom"
/>
