import type { MenuItem } from "@yaa/contracts/plugin-manifest";
import type { Command } from "../commands/index.ts";
import type { MenuTarget } from "../projects/project-menu.ts";
import type { ProjectsController } from "../projects/projects.svelte.ts";
import type { WorkflowStart } from "./start-run.svelte.ts";

type WorkflowCommandsOptions = {
	projects: ProjectsController;
	start: WorkflowStart;
	// The row a context menu in the project tree is open on.
	menuTarget(): MenuTarget | undefined;
};

// A worktree's context menu offers the workflows that take a worktree.
export const workflowMenus: readonly MenuItem[] = [
	{
		menu: "worktree",
		command: "workflow.runOnWorktree",
		title: "Run a workflow…",
		group: "open",
	},
];

// Run a workflow, in the open project, and on a worktree from its menu
// (docs/spec/10-workflows.md, Starting a run).
export const workflowCommands = ({
	projects,
	start,
	menuTarget,
}: WorkflowCommandsOptions): Command[] => [
	{
		id: "workflow.run",
		title: "Run a workflow",
		category: "Workflow",
		when: "project.selected",
		run: () => {
			const { selected } = projects;
			if (selected !== undefined) start.start(selected.id);
		},
	},
	{
		id: "workflow.runOnWorktree",
		title: "Run a workflow on the worktree",
		category: "Workflow",
		when: "worktree.selected",
		run: () => {
			const target = menuTarget();
			const project = target?.project ?? projects.selected?.id;
			const worktree = target?.worktree ?? projects.worktree?.id;
			if (project === undefined || worktree === undefined) return;
			start.start(project, { kind: "worktree", id: worktree });
		},
	},
];
