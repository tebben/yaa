<script lang="ts">
import { Rss } from "@lucide/svelte";
import { Menu } from "@yaa/ui";
import type { Knowledge, SourceOption } from "./knowledge.svelte.ts";
import { sourceIcon } from "./source-icon.ts";

// Follows a source other than a folder in a space: a project's issues or
// change requests through its connectors, or a plugin's source. What it
// offers is read as the menu opens; a followed source is kept in sync.
let { knowledge, space }: { knowledge: Knowledge; space: string } = $props();

let open = $state(false);
let options = $state<SourceOption[]>([]);
const followed = $derived(
	new Set(
		knowledge.sources
			.filter((source) => source.space === space)
			.map((source) => `${source.kind}:${source.ref}`),
	),
);
const items = $derived(
	options
		.filter((option) => !followed.has(`${option.kind}:${option.ref}`))
		.map((option) => ({
			value: `${option.kind}:${option.ref}`,
			label: option.name,
			icon: sourceIcon({ kind: option.kind, mode: "watch" }),
		})),
);

const toggle = async (next: boolean) => {
	open = next;
	if (next) options = await knowledge.sourceOptions(space);
};
const pick = (value: string) => {
	const option = options.find((o) => `${o.kind}:${o.ref}` === value);
	if (option !== undefined) void knowledge.follow(space, option, "watch");
};
</script>

<Menu
	icon={Rss}
	label="Follow issues, change requests or a plugin's source"
	{items}
	value=""
	empty="Nothing else to follow here"
	{open}
	onopenchange={(next) => void toggle(next)}
	onselect={pick}
	side="bottom"
	align="end"
/>
