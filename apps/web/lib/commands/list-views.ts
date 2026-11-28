import type { Disposable } from "@yaa/contracts/protocol";
import type { ListNavigation } from "@yaa/plugin-api/ui";

// The lists open views registered, per worktree and view (a panel kind or an
// overlay id), for the app's list keys.
export const createListViews = () => {
	const lists = new Map<string, ListNavigation>();
	const key = (worktree: string, view: string) => `${worktree} ${view}`;

	return {
		register(worktree: string, view: string, list: ListNavigation): Disposable {
			const id = key(worktree, view);
			// The latest wins: when the grid rebuilds, a panel's successor
			// mounts before the panel is destroyed.
			lists.set(id, list);
			return {
				dispose() {
					if (lists.get(id) === list) lists.delete(id);
				},
			};
		},
		of: (worktree: string, view: string) => lists.get(key(worktree, view)),
	};
};

export type ListViews = ReturnType<typeof createListViews>;
