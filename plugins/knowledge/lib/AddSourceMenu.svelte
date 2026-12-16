<script lang="ts">
import {
	Cloud,
	FolderSync,
	GitPullRequest,
	Globe,
	MessagesSquare,
	Plus,
} from "@lucide/svelte";
import { Menu } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The sources a space can follow, each opening its sheet: a folder, a
// folder of each files connector, such as Proton Drive, issues or pull
// requests, a Teams channel, a web page. A drive that is signed out opens
// its card in Settings instead. On a space's home it is a link at the end
// of the Sources heading.
let {
	knowledge,
	keys,
	look = "button",
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	look?: "button" | "link";
} = $props();
let open = $state(false);
const DRIVE = "drive:";
</script>

<Menu
	icon={Plus}
	text="Add source"
	{look}
	chevron={false}
	label="Add source"
	items={[
		{ value: "folder", label: "Folder…", icon: FolderSync },
		...knowledge.drives.map((drive) => ({
			value: `${DRIVE}${drive.id}`,
			label: `${drive.title} folder…`,
			icon: Cloud,
		})),
		{ value: "items", label: "Issues or pull requests…", icon: GitPullRequest },
		{ value: "messages", label: "Teams channel…", icon: MessagesSquare },
		{ value: "url", label: "Web page…", icon: Globe },
	]}
	value=""
	{open}
	onopenchange={(next) => {
		open = next;
		if (next) void knowledge.loadDrives();
	}}
	onselect={(value) => {
		if (value === "folder") {
			keys.sheet = { kind: "folder", of: { kind: "folder" } };
		} else if (value.startsWith(DRIVE)) {
			const drive = knowledge.drives.find(
				({ id }) => `${DRIVE}${id}` === value,
			);
			if (drive !== undefined) keys.addDriveFolder(drive);
		} else if (value === "url") keys.sheet = { kind: "url" };
		else keys.chooseSource(value === "messages");
	}}
	side="bottom"
	align="end"
/>
