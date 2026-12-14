import type { MenuItem } from "@yaa/contracts/plugin-manifest";
import type { Command } from "../commands/index.ts";
import type { MenuTarget } from "./project-menu.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import type { SshProjectsController } from "./ssh-projects.ts";
import type { WorktreesController } from "./worktrees.svelte.ts";

type ProjectCommandsOptions = {
	projects: ProjectsController;
	worktrees: WorktreesController;
	ssh: SshProjectsController;
	// Shows the project's page in the settings screen.
	openProjectSettings(project: string): void;
	// Shows the left menu if it is hidden, resolving once it is on screen.
	showMenu(): Promise<void>;
	highlight(): void;
	// The row a context menu in the project tree is open on, which the
	// commands act on in place of the open project and worktree.
	menuTarget(): MenuTarget | undefined;
	// Opens a checkout's folder in the system's file manager.
	reveal(worktree: string): void;
	copy(text: string): void;
};

// The context menus of a project and of a worktree in the left menu.
export const projectMenus: readonly MenuItem[] = [
	{
		menu: "project",
		command: "project.settings",
		title: "Settings",
		group: "open",
	},
	{
		menu: "project",
		command: "project.reveal",
		title: "Open in file manager",
		// A folder on an SSH host is not on this machine.
		when: "!project.ssh",
		group: "open",
	},
	{
		menu: "project",
		command: "project.reconnect",
		title: "Reconnect",
		when: "project.ssh",
		group: "open",
	},
	{
		menu: "project",
		command: "project.remove",
		title: "Remove from the list",
		group: "remove",
		danger: true,
	},
	{ menu: "worktree", command: "worktree.open", title: "Open", group: "open" },
	{
		menu: "worktree",
		command: "worktree.copyBranch",
		title: "Copy branch name",
		group: "open",
	},
	{
		menu: "worktree",
		command: "worktree.clearError",
		title: "Dismiss error",
		group: "state",
	},
	{
		menu: "worktree",
		command: "worktree.markRead",
		title: "Mark replies read",
		group: "state",
	},
	{
		menu: "worktree",
		command: "worktree.archive",
		title: "Archive",
		group: "end",
	},
	{
		menu: "worktree",
		command: "worktree.archiveOrDelete",
		title: "Archive or delete…",
		group: "end",
		danger: true,
	},
];

// The commands of the project list in the left menu and its worktrees.
export const projectCommands = ({
	projects,
	worktrees,
	ssh,
	openProjectSettings,
	showMenu,
	highlight,
	menuTarget,
	reveal,
	copy,
}: ProjectCommandsOptions): Command[] => {
	// The project and worktree the commands act on.
	const target = (): MenuTarget | undefined => {
		const { place } = projects;
		return menuTarget() ?? place;
	};
	const project = () => {
		const id = target()?.project;
		return projects.projects.find((one) => one.id === id);
	};
	const worktree = () => {
		const id = target()?.worktree;
		return project()?.worktrees.find((one) => one.id === id);
	};
	return [
		{
			id: "project.settings",
			title: "Project settings",
			category: "Project",
			when: "project.selected",
			run: () => {
				const id = project()?.id;
				if (id !== undefined) openProjectSettings(id);
			},
		},
		{
			id: "project.reveal",
			title: "Open project folder in file manager",
			category: "Project",
			when: "project.selected && !project.ssh",
			run: () => {
				const main = project()?.worktrees.find(({ index }) => index === 0);
				if (main !== undefined) reveal(main.id);
			},
		},
		{
			id: "project.add",
			title: "Add project",
			category: "Project",
			run: projects.add,
		},
		{
			id: "project.addSsh",
			title: "Add project over SSH",
			category: "Project",
			run: ssh.add,
		},
		{
			id: "project.reconnect",
			title: "Reconnect SSH project",
			category: "Project",
			when: "project.ssh",
			run: () => {
				const id = project()?.id;
				if (id !== undefined) ssh.reconnect(id);
			},
		},
		{
			id: "project.forwardPort",
			title: "Forward port",
			category: "Project",
			when: "project.ssh",
			run: () => {
				const id = project()?.id;
				if (id !== undefined) ssh.forward(id);
			},
		},
		{
			id: "project.forwardedPorts",
			title: "Forwarded ports",
			category: "Project",
			run: ssh.showForwards,
		},
		{
			id: "project.remove",
			title: "Remove project from the list",
			category: "Project",
			when: "project.selected",
			run: () => {
				const id = project()?.id;
				if (id !== undefined) projects.remove(id);
			},
		},
		{
			id: "worktree.new",
			title: "New worktree",
			category: "Worktree",
			when: "project.selected",
			run: () => {
				const { selected } = projects;
				if (selected !== undefined) worktrees.create(selected.id);
			},
		},
		{
			id: "worktree.newFrom",
			title: "New worktree from branch",
			category: "Worktree",
			when: "project.selected",
			run: () => {
				const { selected } = projects;
				if (selected !== undefined) worktrees.createFrom(selected.id);
			},
		},
		{
			id: "worktree.addExisting",
			title: "Add existing worktree",
			category: "Worktree",
			when: "project.selected",
			run: () => {
				const { selected } = projects;
				if (selected !== undefined) worktrees.pickFound(selected.id);
			},
		},
		{
			id: "worktree.newFromIssue",
			title: "New worktree from issue",
			category: "Worktree",
			when: "project.selected",
			run: () => {
				const { selected } = projects;
				if (selected !== undefined) worktrees.pickIssue(selected.id);
			},
		},
		{
			id: "worktree.archive",
			title: "Archive worktree",
			category: "Worktree",
			when: "worktree.selected",
			run: () => {
				const at = target();
				if (at?.worktree !== undefined)
					worktrees.end.archive(at.project, at.worktree);
			},
		},
		{
			id: "worktree.archiveOrDelete",
			title: "Archive or delete worktree…",
			category: "Worktree",
			when: "worktree.selected",
			run: () => {
				const at = target();
				if (at?.worktree !== undefined)
					worktrees.end.ask(at.project, at.worktree);
			},
		},
		{
			id: "worktree.undoArchive",
			title: "Undo archiving the worktree",
			category: "Worktree",
			enabled: () => worktrees.end.archived !== undefined,
			run: worktrees.end.undo,
		},
		// From a worktree's context menu.
		{
			id: "worktree.open",
			run: () => {
				const at = menuTarget();
				if (at?.worktree !== undefined) projects.go(at);
			},
		},
		{
			id: "worktree.copyBranch",
			title: "Copy branch name",
			category: "Worktree",
			when: "worktree.open",
			run: () => {
				const branch = worktree()?.branch;
				if (branch !== undefined) copy(branch);
			},
		},
		{
			id: "worktree.restore",
			title: "Restore archived worktree",
			category: "Worktree",
			run: worktrees.pickArchived,
		},
		{
			id: "worktree.states",
			title: "Show worktree states",
			category: "Worktree",
			run: worktrees.showStates,
		},
		{
			id: "worktree.markDone",
			title: "Mark worktree ready to finish",
			category: "Worktree",
			when: "worktree.selected && !worktree.done",
			run: () => {
				const { worktree } = projects;
				if (worktree !== undefined) worktrees.setDone(worktree.id, true);
			},
		},
		{
			id: "worktree.unmarkDone",
			title: "Mark worktree not ready to finish",
			category: "Worktree",
			when: "worktree.done",
			run: () => {
				const { worktree } = projects;
				if (worktree !== undefined) worktrees.setDone(worktree.id, false);
			},
		},
		{
			id: "worktree.clearError",
			title: "Dismiss worktree error",
			category: "Worktree",
			when: "worktree.error",
			run: () => {
				const id = target()?.worktree;
				if (id !== undefined) worktrees.clearError(id);
			},
		},
		{
			id: "worktree.markRead",
			title: "Mark worktree replies read",
			category: "Worktree",
			when: "worktree.unread",
			run: () => {
				const id = target()?.worktree;
				if (id !== undefined) worktrees.markRead(id);
			},
		},
		{
			id: "worktree.permissionMode",
			title: "Set permission mode",
			category: "Worktree",
			when: "worktree.open",
			run: () => {
				const { worktree } = projects;
				if (worktree !== undefined) worktrees.pickPermissionMode(worktree);
			},
		},
		{
			id: "worktree.nextAttention",
			title: "Next worktree that needs attention",
			category: "Worktree",
			run: projects.nextAttention,
		},
		{
			id: "worktree.next",
			title: "Next worktree",
			category: "Worktree",
			run: () => projects.step(1),
		},
		{
			id: "worktree.previous",
			title: "Previous worktree",
			category: "Worktree",
			run: () => projects.step(-1),
		},
		{
			id: "menu.search",
			title: "Search projects",
			category: "Project",
			// Only the Projects section shows the project tree and its search.
			when: "section.id == projects",
			run: () => {
				highlight();
				showMenu().then(projects.focusSearch);
			},
		},
		// Escape in the menu's search field clears it and moves to the tree.
		{
			id: "menu.leaveSearch",
			when: "focus.region == menu && inputFocus && section.id == projects",
			run: () => {
				projects.closeSearch();
				highlight();
				projects.focusTree();
			},
		},
	];
};
