import type { Worktree } from "@yaa/contracts/projects";

// What the footer says after opening a change request's worktree: where it
// was found when yaa did not list it, and what core noted, such as a branch
// that is not at the request's head. Nothing for a worktree yaa listed or
// made that needs no word.
export const refNotice = ({
	worktree,
	how,
	note,
}: {
	worktree: Pick<Worktree, "branch" | "path">;
	how: "listed" | "adopted" | "created";
	note?: string | undefined;
}): string | undefined => {
	const adopted =
		how === "adopted"
			? `Added the worktree at ${worktree.path}, where ${worktree.branch} is checked out`
			: undefined;
	const parts = [adopted, note].filter((part) => part !== undefined);
	return parts.length === 0 ? undefined : parts.join(". ");
};
