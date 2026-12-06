<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import Search from "@lucide/svelte/icons/search";
import type { RequestBadge } from "@yaa/contracts/change-requests";
import { IconButton, TextField } from "@yaa/ui";
import ProjectTree from "./ProjectTree.svelte";
import type { ProjectsController } from "./projects.svelte.ts";
import type { WorktreesController } from "./worktrees.svelte.ts";

// The left menu's content: the search and add buttons, the search field while
// it shows, and the project tree it filters.
let {
	projects,
	worktrees,
	badgeOf,
	addShortcut,
}: {
	projects: ProjectsController;
	worktrees: WorktreesController;
	badgeOf(project: string, branch: string): RequestBadge | undefined;
	addShortcut: readonly string[] | undefined;
} = $props();
</script>

<div class="flex h-control items-center justify-between pr-1.5 pl-3">
	<h2 class="text-xs tracking-wide text-text-muted uppercase">Projects</h2>
	<span class="flex items-center">
		<IconButton
			icon={Search}
			label="Search projects"
			onclick={projects.focusSearch}
		/>
		<IconButton
			icon={Plus}
			label="Add project"
			shortcut={addShortcut}
			onclick={projects.add}
		/>
	</span>
</div>
{#if projects.searchShown}
	<search>
		<form
			class="mx-3 mt-1 mb-2"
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
<div class="min-h-0 flex-1 overflow-y-auto">
	<ProjectTree {projects} {worktrees} {badgeOf} />
	{#if projects.projects.length === 0}
		<p class="px-3 py-1 text-text-muted">No projects yet.</p>
	{:else if projects.tree.length === 0}
		<p class="px-3 py-1 text-text-muted">Nothing matches.</p>
	{/if}
</div>
