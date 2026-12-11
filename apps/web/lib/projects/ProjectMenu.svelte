<script lang="ts">
import FolderPlus from "@lucide/svelte/icons/folder-plus";
import GitBranchPlus from "@lucide/svelte/icons/git-branch-plus";
import Search from "@lucide/svelte/icons/search";
import Server from "@lucide/svelte/icons/server";
import type { RequestBadge } from "@yaa/contracts/change-requests";
import type { Worktree } from "@yaa/contracts/projects";
import { IconButton, TextField } from "@yaa/ui";
import ProjectTree from "./ProjectTree.svelte";
import type { ProjectMenu } from "./project-menu.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import type { SshProjectsController } from "./ssh-projects.ts";
import type { WorktreesController } from "./worktrees.svelte.ts";

// The left menu's content: a row of buttons, the search field while it
// shows, and the project tree it filters. The buttons' keys come from the
// commands they run.
let {
	projects,
	worktrees,
	ssh,
	menu,
	badgeOf,
	folderIcons,
	shortcuts,
}: {
	projects: ProjectsController;
	worktrees: WorktreesController;
	ssh: SshProjectsController;
	menu: ProjectMenu;
	badgeOf(project: string, worktree: Worktree): RequestBadge | undefined;
	folderIcons: boolean;
	shortcuts: {
		add: readonly string[] | undefined;
		addSsh: readonly string[] | undefined;
		newWorktree: readonly string[] | undefined;
		search: readonly string[] | undefined;
	};
} = $props();
const selected = $derived(projects.selected);
</script>

<div
	class="flex h-panel-header shrink-0 items-center justify-between border-b border-border/75 px-1.5"
>
	<span class="flex items-center">
		<IconButton
			icon={FolderPlus}
			label="Add project"
			shortcut={shortcuts.add}
			onclick={projects.add}
		/>
		<IconButton
			icon={Server}
			label="Add project over SSH"
			shortcut={shortcuts.addSsh}
			onclick={ssh.add}
		/>
		<IconButton
			icon={GitBranchPlus}
			label="New worktree"
			shortcut={shortcuts.newWorktree}
			disabled={selected === undefined}
			onclick={() => selected && worktrees.create(selected.id)}
		/>
	</span>
	{#if !projects.searchShown}
		<IconButton
			icon={Search}
			label="Search projects"
			shortcut={shortcuts.search}
			onclick={projects.focusSearch}
		/>
	{/if}
</div>
{#if projects.searchShown}
	<search>
		<form
			class="mx-3 mt-2 mb-2"
			onsubmit={(event) => {
				event.preventDefault();
				projects.focusTree();
			}}
			onfocusout={projects.searchLeft}
		>
			<TextField
				icon={Search}
				placeholder="Search"
				aria-label="Search projects"
				bind:value={() => projects.query, (text) => (projects.query = text)}
				{@attach projects.searchField}
			/>
		</form>
	</search>
{/if}
<div class="min-h-0 flex-1 overflow-y-auto py-2">
	<ProjectTree {projects} {worktrees} {ssh} {menu} {badgeOf} {folderIcons} />
	{#if projects.projects.length === 0}
		<p class="px-3 py-1 text-text-muted">No projects yet.</p>
	{:else if projects.tree.length === 0}
		<p class="px-3 py-1 text-text-muted">Nothing matches.</p>
	{/if}
</div>
