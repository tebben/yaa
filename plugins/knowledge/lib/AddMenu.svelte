<script lang="ts">
import {
	ClipboardPaste,
	FilePlus,
	FolderInput,
	FolderSync,
	Plus,
} from "@lucide/svelte";
import { Menu } from "@yaa/ui";
import { startFilter } from "../format.ts";
import FollowSheet from "./FollowSheet.svelte";
import type { Knowledge, SourceOption } from "./knowledge.svelte.ts";
import { sourceIcon } from "./source-icon.ts";

// What adds to a space: files, a folder once or kept in sync, pasted text,
// and, read as the menu opens, the sources it can follow: a project's
// issues or change requests, a channel, a plugin's source. Following one
// opens the follow sheet first.
let {
	knowledge,
	space,
	open = $bindable(false),
	onpaste,
}: {
	knowledge: Knowledge;
	space: string;
	open?: boolean;
	onpaste: () => void;
} = $props();

let options = $state<SourceOption[]>([]);
let following = $state<SourceOption | undefined>(undefined);
const followed = $derived(
	new Set(
		knowledge.sources
			.filter((source) => source.space === space)
			.map((source) => `${source.kind}:${source.ref}`),
	),
);
const follows = $derived(
	options
		.filter((option) => !followed.has(`${option.kind}:${option.ref}`))
		.map((option) => ({
			value: `${option.kind}:${option.ref}`,
			label: option.name,
			icon: sourceIcon({ kind: option.kind, mode: "watch" }),
		})),
);
const adds = {
	files: () => void knowledge.addFiles(space),
	once: () => void knowledge.addFolder(space, "once"),
	watch: () => void knowledge.addFolder(space, "watch"),
	paste: () => onpaste(),
};
const isAdd = (value: string): value is keyof typeof adds => value in adds;

const toggle = async (next: boolean) => {
	open = next;
	if (next) options = await knowledge.sourceOptions(space);
};
</script>

<Menu
	icon={Plus}
	text="Add"
	look="button"
	label={`Add to ${knowledge.spaceName(space)}`}
	items={[
		{ value: "files", label: "Files…", icon: FilePlus },
		{ value: "once", label: "A folder, read once…", icon: FolderInput },
		{ value: "watch", label: "A folder, kept in sync…", icon: FolderSync },
		{ value: "paste", label: "Pasted text", icon: ClipboardPaste },
	]}
	value=""
	{open}
	onopenchange={(next) => void toggle(next)}
	onselect={(value) => {
		if (isAdd(value)) adds[value]();
	}}
	more={follows.length === 0
		? []
		: [
				{
					heading: "Follow",
					items: follows,
					layout: "dense",
					value: "",
					onselect: (value) => {
						following = options.find((o) => `${o.kind}:${o.ref}` === value);
						open = false;
					},
				},
			]}
	side="bottom"
	align="end"
/>
{#if following !== undefined}
	{@const option = following}
	<FollowSheet
		{knowledge}
		{space}
		{option}
		filter={startFilter(option.kind)}
		onsave={(filter) => void knowledge.follow(space, option, "watch", filter)}
		onclose={() => {
			following = undefined;
		}}
	/>
{/if}
