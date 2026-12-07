<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Folder from "@lucide/svelte/icons/folder";
import GitBranchPlus from "@lucide/svelte/icons/git-branch-plus";
import X from "@lucide/svelte/icons/x";
import type { RequestBadge } from "@yaa/contracts/change-requests";
import { ContextMenu, Icon } from "@yaa/ui";
import type { ProjectMenu } from "./project-menu.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import RowAction from "./RowAction.svelte";
import SettledList from "./SettledList.svelte";
import WorktreeRow from "./WorktreeRow.svelte";
import type { WorktreesController } from "./worktrees.svelte.ts";

// Projects with their worktrees, drawn as a branch graph (docs/design/ui.md).
// Hover actions are for the mouse; the palette reaches the same by key, and
// each project and worktree has a context menu.
let {
	projects,
	worktrees: actions,
	menu,
	badgeOf,
	folderIcons,
}: {
	projects: ProjectsController;
	worktrees: WorktreesController;
	menu: ProjectMenu;
	// A worktree's change request, from its project and branch.
	badgeOf(project: string, branch: string): RequestBadge | undefined;
	// A folder icon before each project's name.
	folderIcons: boolean;
} = $props();
const place = $derived(projects.place);
</script>

<ContextMenu
	label="Project actions"
	items={(event) => menu.items(event.target)}
	onclose={menu.close}
	class="contents"
>
	<ul
		class="flex flex-col gap-3"
		data-focus-entry-scope
		{@attach projects.treeList}
	>
		{#each projects.tree as { project, worktrees, settled } (project.id)}
			{@const expanded = projects.isExpanded(project.id)}
			{@const overview = place?.project === project.id && !place.worktree}
			{@const pending = actions.creating.filter(
				(item) => item.project === project.id,
			)}
			{@const created = worktrees.length - 1}
			<li>
				<div
					class={[
						"yaa-row group flex h-control items-center gap-1.5 pr-2.5 pl-1",
						overview && "yaa-row-selected",
					]}
				>
					<button
						type="button"
						tabindex="-1"
						class="flex h-full w-4.5 shrink-0 cursor-pointer items-center justify-center text-text-muted hover:text-text"
						aria-label={expanded ? "Collapse" : "Expand"}
						onclick={() => projects.toggle(project.id)}
					>
						<Icon
							icon={expanded ? ChevronDown : ChevronRight}
							class="size-3.5"
						/>
					</button>
					<button
						type="button"
						class="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 pl-1 text-left font-medium text-text outline-none"
						title={project.path}
						aria-current={overview || undefined}
						data-focus-entry={overview ? "" : undefined}
						data-menu-project={project.id}
						onclick={() => projects.go({ project: project.id })}
					>
						{#if folderIcons}
							<Icon icon={Folder} class="size-3.5 shrink-0 text-text-muted" />
						{/if}
						<!-- Two fonts on one baseline, as in a worktree's row. -->
						<span class="flex min-w-0 flex-1 items-baseline gap-2">
							<span class="truncate">{project.name}</span>
							{#if !expanded && created > 0}
								<span
									class="ml-auto font-mono text-xs leading-none font-normal text-text-muted tabular-nums group-hover:hidden"
									title="{created} worktrees"
									>{created}</span
								>
							{/if}
						</span>
					</button>
					<div class="hidden items-center group-hover:flex">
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
						{#each worktrees as worktree, index (worktree.id)}
							{@const main = worktree.index === 0}
							<WorktreeRow
								branch={worktree.branch}
								menuTarget={{ project: project.id, worktree: worktree.id }}
								title="{worktree.path}, YAA_WORKTREE_INDEX={worktree.index}"
								{main}
								last={index === worktrees.length - 1 && pending.length === 0}
								selected={place?.worktree === worktree.id}
								busy={actions.isFinishing(worktree.id)}
								state={projects.stateOf(worktree.id)}
								badge={badgeOf(project.id, worktree.branch)}
								issue={worktree.issue}
								onselect={() =>
									projects.go({ project: project.id, worktree: worktree.id })}
								onfinish={main
									? undefined
									: () => actions.finish(project.id, worktree.id)}
							/>
						{/each}
						{#each pending as item, index (item)}
							<WorktreeRow
								branch={item.branch}
								title="Creating {item.branch}"
								main={false}
								last={index === pending.length - 1}
								selected={false}
								busy
							/>
						{/each}
						{#if settled.length > 0}
							<SettledList
								{settled}
								shown={projects.isSettledShown(project.id)}
								isFinishing={actions.isFinishing}
								ontoggle={() => projects.toggleSettled(project.id)}
								onreopen={(id) => actions.reopen(project.id, id)}
								onremove={(id) => actions.finish(project.id, id)}
							/>
						{/if}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
</ContextMenu>
