import type { BranchChanges } from "@yaa/contracts/worktree-files";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { coalesce } from "@yaa/ui";

// What the branch changed since its base, folded at first: read again with
// the changes, and only while unfolded or counted
// (docs/spec/06-git-review-pr.md).
export const createBranchChanges = (
	panel: PanelContext,
	fail: (problem: unknown) => void,
) => {
	let changes = $state.raw<BranchChanges>();
	let open = $state(false);
	// One at a time, so an older answer never lands after a newer one.
	const read = coalesce(async () => {
		changes = await panel.git.branchChanges();
	}, fail);
	return {
		read,
		get base() {
			return changes?.base ?? null;
		},
		get files() {
			return changes?.files ?? [];
		},
		get open() {
			return open;
		},
		toggle() {
			open = !open;
		},
		show(path: string, focus: boolean, keep = false) {
			const base = changes?.base;
			const file = changes?.files.find((one) => one.path === path);
			if (base == null || file === undefined) return;
			panel.openDocument({
				target: {
					kind: "branch",
					path,
					base: base.commit,
					...(file.originalPath === undefined
						? {}
						: { originalPath: file.originalPath }),
				},
				keep,
				focus,
			});
		},
	};
};

export type BranchChangesController = ReturnType<typeof createBranchChanges>;
