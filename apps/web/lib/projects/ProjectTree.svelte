<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Folder from "@lucide/svelte/icons/folder";
import GitBranchPlus from "@lucide/svelte/icons/git-branch-plus";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import Server from "@lucide/svelte/icons/server";
import ServerOff from "@lucide/svelte/icons/server-off";
import X from "@lucide/svelte/icons/x";
import type { RequestBadge } from "@yaa/contracts/change-requests";
import type { Worktree } from "@yaa/contracts/projects";
import { Icon } from "@yaa/ui";
import ArchivedList from "./ArchivedList.svelte";
import FoldedCount from "./FoldedCount.svelte";
import OverviewRow from "./OverviewRow.svelte";
import type { ProjectMenu } from "./project-menu.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import RowAction from "./RowAction.svelte";
import { projectPlace } from "./ssh-picks.ts";
import type { SshProjectsController } from "./ssh-projects.ts";
import WorktreeRow from "./WorktreeRow.svelte";
import type { WorktreesController } from "./worktrees.svelte.ts";

// Projects with their worktrees under an indent guide (docs/design/ui.md).
// Hover actions are for the mouse; the palette reaches the same by key, and
// each project and worktree has a context menu.
let {
	projects,
	worktrees: actions,
	ssh,
	menu,
	badgeOf,
	folderIcons,
}: {
	projects: ProjectsController;
	worktrees: WorktreesController;
	ssh: SshProjectsController;
	menu: ProjectMenu;
	// A worktree's change request, from its project and the worktree.
	badgeOf(project: string, worktree: Worktree): RequestBadge | undefined;
	// A folder icon before each project's name.
	folderIcons: boolean;
} = $props();
const place = $derived(projects.place);
</script>

<ul
	class="flex flex-col gap-3"
	data-focus-entry-scope
	{@attach projects.treeList}
>
	{#each projects.tree as { project, worktrees, archived } (project.id)}
		{@const expanded = projects.isExpanded(project.id)}
		{@const overview = place?.project === project.id && !place.worktree}
		{@const pending = actions.creating.filter(
			(item) => item.project === project.id,
		)}
		{@const created = worktrees.length - 1}
		{@const connection = project.ssh?.connection.state}
		<li>
			<div
				class={[
					"yaa-row group flex h-control items-center gap-1.5 pr-2.5 pl-1",
					overview && !expanded && "yaa-row-selected",
				]}
				{@attach menu.project(project.id)}
			>
				<button
					type="button"
					tabindex="-1"
					class="flex h-full w-4.5 shrink-0 cursor-pointer items-center justify-center text-text-muted hover:text-text"
					aria-label={expanded ? "Collapse" : "Expand"}
					onclick={() => projects.toggle(project.id)}
				>
					<Icon icon={expanded ? ChevronDown : ChevronRight} class="size-3.5" />
				</button>
				<button
					type="button"
					class="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 pl-1 text-left font-medium text-text outline-none"
					title={projectPlace(project)}
					aria-current={(overview && !expanded) || undefined}
					data-focus-entry={overview && !expanded ? "" : undefined}
					onclick={() => projects.go({ project: project.id })}
				>
					<!-- A project on an SSH host always shows where it is. -->
					{#if connection === "disconnected"}
						<Icon icon={ServerOff} class="size-3.5 shrink-0 text-state-error" />
					{:else if connection !== undefined}
						<Icon icon={Server} class="size-3.5 shrink-0 text-text-muted" />
					{:else if folderIcons}
						<Icon icon={Folder} class="size-3.5 shrink-0 text-text-muted" />
					{/if}
					<!-- Two fonts on one baseline, as in a worktree's row. -->
					<span class="flex min-w-0 flex-1 items-baseline gap-2">
						<span class="truncate">{project.name}</span>
						{#if !expanded}
							<FoldedCount
								count={created}
								urgent={projects.waiting(project).state}
							/>
						{/if}
					</span>
				</button>
				<div class="hidden items-center group-hover:flex">
					{#if connection === "disconnected"}
						<RowAction
							icon={RefreshCw}
							label="Reconnect {project.name}"
							onclick={() => ssh.reconnect(project.id)}
						/>
					{/if}
					<RowAction
						icon={GitBranchPlus}
						label="New worktree in {project.name}"
						onclick={() => actions.create(project.id)}
					/>
					<RowAction
						icon={X}
						label="Remove {project.name} from the list"
						onclick={() => projects.remove(project.id)}
					/>
				</div>
			</div>
			{#if expanded}
				<ul>
					<OverviewRow
						selected={overview}
						onselect={() => projects.go({ project: project.id })}
					/>
					{#each worktrees as worktree (worktree.id)}
						{@const main = worktree.index === 0}
						<WorktreeRow
							branch={worktree.branch}
							menu={menu.worktree(project.id, worktree.id, main)}
							title="{worktree.path}, YAA_WORKTREE_INDEX={worktree.index}"
							{main}
							selected={place?.worktree === worktree.id}
							busy={actions.end.isBusy(worktree.id)}
							state={projects.stateOf(worktree.id)}
							age={projects.ageOf(worktree.id)}
							run={projects.runOf(worktree.id)}
							badge={badgeOf(project.id, worktree)}
							issue={worktree.issue}
							onselect={() =>
								projects.go({ project: project.id, worktree: worktree.id })}
							onarchive={main
								? undefined
								: () => actions.end.archive(project.id, worktree.id)}
							ondelete={main
								? undefined
								: () => actions.end.ask(project.id, worktree.id)}
						/>
					{/each}
					{#each pending as item (item)}
						<WorktreeRow
							branch={item.branch}
							title="Creating {item.branch}"
							main={false}
							selected={false}
							busy
						/>
					{/each}
					{#if archived.length > 0}
						<ArchivedList
							{archived}
							shown={projects.isArchivedShown(project.id)}
							isBusy={actions.end.isBusy}
							badgeOf={(worktree) => badgeOf(project.id, worktree)}
							ontoggle={() => projects.toggleArchived(project.id)}
							onrestore={(id) => actions.restore(project.id, id)}
							ondelete={(id) => actions.end.ask(project.id, id)}
						/>
					{/if}
				</ul>
			{/if}
		</li>
	{/each}
</ul>
