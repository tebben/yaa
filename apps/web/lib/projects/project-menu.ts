import type { Context } from "@yaa/commands/when";
import type { ContextMenuItem } from "@yaa/ui";

// A project, or a worktree of it, in the project tree.
export type MenuTarget = { project: string; worktree?: string | undefined };

// The context menus of the project tree (docs/spec/02-worktrees.md): one on a
// project, one on a worktree. While one is open, the project and worktree
// commands act on the row it opened on, not on the one open in the grid.
export const createProjectMenu = (
	menu: (location: string, at: Context) => readonly ContextMenuItem[],
) => {
	let target: MenuTarget | undefined;
	return {
		// The row the open menu is on, if one is.
		get target() {
			return target;
		},
		// The items for the row an event is on: its button carries
		// `data-menu-project`, and a worktree's `data-menu-worktree`, with
		// `data-menu-main` on the main checkout.
		items(on: EventTarget | null): readonly ContextMenuItem[] {
			const row =
				on instanceof Element
					? on.closest<HTMLElement>("[data-menu-project]")
					: null;
			const project = row?.dataset["menuProject"];
			if (row === null || project === undefined) {
				target = undefined;
				return [];
			}
			const worktree = row.dataset["menuWorktree"];
			target = worktree === undefined ? { project } : { project, worktree };
			return worktree === undefined
				? menu("project", { "project.selected": true })
				: menu("worktree", {
						"project.selected": true,
						"worktree.open": true,
						"worktree.selected": row.dataset["menuMain"] === undefined,
					});
		},
		close() {
			target = undefined;
		},
	};
};

export type ProjectMenu = ReturnType<typeof createProjectMenu>;
