<script lang="ts">
import {
	FolderSync,
	GitPullRequest,
	Globe,
	MessagesSquare,
	Plus,
} from "@lucide/svelte";
import { Menu } from "@yaa/ui";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The sources a space can follow, each opening its sheet: a folder, issues
// or pull requests, a Teams channel, a web page.
// On a space's home it is a link at the end of the Sources heading.
let { keys, look = "button" }: { keys: SectionKeys; look?: "button" | "link" } =
	$props();
let open = $state(false);
</script>

<Menu
	icon={Plus}
	text="Add source"
	{look}
	chevron={false}
	label="Add source"
	items={[
		{ value: "folder", label: "Folder…", icon: FolderSync },
		{ value: "items", label: "Issues or pull requests…", icon: GitPullRequest },
		{ value: "messages", label: "Teams channel…", icon: MessagesSquare },
		{ value: "url", label: "Web page…", icon: Globe },
	]}
	value=""
	{open}
	onopenchange={(next) => {
		open = next;
	}}
	onselect={(value) => {
		if (value === "folder") keys.sheet = { kind: "folder" };
		else if (value === "url") keys.sheet = { kind: "url" };
		else keys.chooseSource(value === "messages");
	}}
	side="bottom"
	align="end"
/>
