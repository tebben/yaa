import type { WorktreeState } from "@yaa/contracts/worktree-state";
import type { ContextMenus } from "../menus/index.ts";

// A project, or a worktree of it, in the project tree.
export type MenuTarget = { project: string; worktree?: string | undefined };

// The context menus of the project tree (docs/spec/02-worktrees.md): one on a
// project, one on a worktree. While one is open, the project and worktree
// commands act on the row it opened on, not on the one open in the grid.
export const createProjectMenu = (
	on: ContextMenus["on"],
	stateOf: (worktree: string) => WorktreeState,
	// Whether a project is on an SSH host.
	isSsh: (project: string) => boolean,
) => {
	let target: MenuTarget | undefined;
	const aimAt = (next: MenuTarget) => ({
		open: () => {
			target = next;
		},
		close: () => {
			target = undefined;
		},
	});
	return {
		// The row the open menu is on, if one is.
		get target() {
			return target;
		},
		project: (project: string) =>
			on("project", {
				...aimAt({ project }),
				keys: () => ({
					"project.selected": true,
					"project.ssh": isSsh(project),
				}),
			}),
		worktree: (project: string, worktree: string, main: boolean) =>
			on("worktree", {
				...aimAt({ project, worktree }),
				keys: () => ({
					"project.selected": true,
					"project.ssh": isSsh(project),
					"worktree.open": true,
					"worktree.selected": !main,
					"worktree.error": stateOf(worktree) === "error",
					"worktree.unread": stateOf(worktree) === "unread",
				}),
			}),
	};
};

export type ProjectMenu = ReturnType<typeof createProjectMenu>;
