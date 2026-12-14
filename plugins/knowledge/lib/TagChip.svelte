<script lang="ts">
import { Pencil, Search, Trash2 } from "@lucide/svelte";
import { Menu } from "@yaa/ui";

// A tag of a space with how many documents have it, whose menu shows those
// documents, renames it or removes it from all of them.
let {
	tag,
	documents,
	onshow,
	onrename,
	onremove,
}: {
	tag: string;
	documents: number | undefined;
	onshow: () => void;
	onrename: () => void;
	onremove: () => void;
} = $props();

let open = $state(false);
const actions = {
	show: () => onshow(),
	rename: () => onrename(),
	remove: () => onremove(),
} as const;
</script>

<Menu
	text={documents === undefined ? tag : `${tag} ${documents}`}
	label={`Tag ${tag}`}
	look="chip"
	items={[
		{ value: "show", label: "Show its documents", icon: Search },
		{ value: "rename", label: "Rename…", icon: Pencil },
		{
			value: "remove",
			label: "Remove from all documents",
			icon: Trash2,
		},
	]}
	value=""
	{open}
	onopenchange={(next) => {
		open = next;
	}}
	onselect={(value) => {
		if (value === "show" || value === "rename" || value === "remove")
			actions[value]();
	}}
	side="bottom"
/>
