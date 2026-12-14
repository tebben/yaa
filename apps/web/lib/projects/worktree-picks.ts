import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import {
	PERMISSION_MODE_LABELS,
	type PermissionMode,
	permissionMode,
} from "@yaa/contracts/permission-modes";
import type { FoundWorktree, Project } from "@yaa/contracts/projects";
import { branchName } from "@yaa/contracts/worktree-name";
import type { PaletteItem, PaletteSource } from "../palette/index.ts";

// The branch a new worktree starts from, the default branch first.
export const branchPick = (
	branches: readonly string[],
	defaultBranch: string,
	accept: (branch: string) => void,
): PaletteSource => {
	const ordered = [
		defaultBranch,
		...branches.filter((branch) => branch !== defaultBranch),
	];
	const items = ordered.map(
		(branch): PaletteItem => ({
			id: branch,
			label: branch,
			mono: true,
			...(branch === defaultBranch ? { detail: "default" } : {}),
		}),
	);
	return {
		label: "Branch to start from",
		placeholder: "Branch to start the worktree from",
		items: (query) => fuzzyMatch(query, items, ({ label }) => label),
		empty: () => "No matching branches",
		accept: ({ id }) => accept(id),
	};
};

// The new worktree's branch name, validated directly as a git branch name.
// Starting from a branch other than the default one, an empty input checks
// that branch out instead. When started from an issue on a project with
// automatic branch naming enabled, `generate` runs as the step opens
// (docs/spec/02-worktrees.md).
export const namePick = ({
	base,
	defaultBranch,
	issueKey,
	generate,
	accept,
}: {
	base: string;
	defaultBranch: string;
	issueKey?: string;
	// Generates a branch name from the issue (and optional typed hint).
	generate?: (hint: string) => Promise<string>;
	accept: (branch: string, checkout: boolean) => void;
}): PaletteSource => {
	const checkout = base !== defaultBranch;
	return {
		label: "New worktree",
		placeholder:
			issueKey !== undefined
				? `Branch name for ${issueKey}`
				: checkout
					? `Branch name, or nothing to check out ${base}`
					: "Branch name",
		...(generate === undefined
			? {}
			: { rewrite: { label: "a branch name", auto: true, run: generate } }),
		items(query) {
			if (query.trim() === "") {
				return checkout
					? [
							{
								id: "checkout",
								label: base.replace(/^[^/]+\//, ""),
								mono: true,
								detail: `Check out ${base}`,
							},
						]
					: [];
			}
			const name = branchName(query);
			return "problem" in name
				? []
				: [
						{
							id: "create",
							label: name.branch,
							mono: true,
							detail: `New branch from ${base}`,
						},
					];
		},
		empty(query) {
			if (query.trim() === "") return "";
			const name = branchName(query);
			return "problem" in name ? name.problem : "";
		},
		accept: ({ id, label }) => accept(label, id === "checkout"),
	};
};

// The id of an issue, typed to start a worktree from it. The tracker resolves
// it, so a bare number or a key both do.
export const issueIdPick = (
	accept: (input: string) => void,
): PaletteSource => ({
	label: "New worktree from issue",
	placeholder: "Issue number or key",
	items: (query) =>
		query.trim() === ""
			? []
			: [{ id: "look-up", label: query.trim(), mono: true, detail: "Look up" }],
	empty: () => "",
	accept: (_item, query) => accept(query.trim()),
});

// The archived worktrees of every project, to restore one.
export const archivedPick = (
	projects: readonly Project[],
	accept: (project: string, worktree: string) => void,
): PaletteSource => {
	// The project of each archived worktree, by the worktree's id.
	const owners = new Map<string, string>();
	const items = projects.flatMap((project) =>
		project.worktrees.flatMap((worktree): PaletteItem[] => {
			if (!worktree.archived) return [];
			owners.set(worktree.id, project.id);
			return [
				{
					id: worktree.id,
					label: worktree.branch,
					mono: true,
					detail: project.name,
				},
			];
		}),
	);
	return {
		label: "Restore archived worktree",
		placeholder: "Branch of an archived worktree",
		items: (query) => fuzzyMatch(query, items, ({ label }) => label),
		empty: () => "No archived worktrees",
		accept({ id }) {
			const project = owners.get(id);
			if (project !== undefined) accept(project, id);
		},
	};
};

// A checkout git has of the project that yaa does not list, by its branch
// and folder, or any folder, picked with the system's picker. `accept` gets
// the folder, or nothing for the picker.
export const foundPick = (
	found: readonly FoundWorktree[],
	accept: (path: string | undefined) => void,
): PaletteSource => {
	const items: PaletteItem[] = found.map(({ path, branch }) => ({
		id: path,
		label: branch ?? "detached",
		mono: true,
		detail: path,
	}));
	// Folders are absolute, so no item of git's has this id.
	const folder: PaletteItem = { id: "", label: "Choose a folder…" };
	return {
		label: "Add existing worktree",
		placeholder: "Worktree git has that yaa does not list",
		...(found.length === 0
			? { notes: ["Git has no other worktrees of this project"] }
			: {}),
		items: (query) => [
			...fuzzyMatch(query, items, ({ label, detail }) => `${label} ${detail}`),
			folder,
		],
		empty: () => "No matching worktrees",
		accept: ({ id }) => accept(id === "" ? undefined : id),
	};
};

// How far the worktree's agents go without asking: the default, then each
// mode of its own, strictest first. `accept` gets no mode for the default.
export const permissionModePick = (
	current: PermissionMode | undefined,
	fallback: PermissionMode,
	accept: (mode: PermissionMode | undefined) => void,
): PaletteSource => {
	const items = [undefined, ...permissionMode.options].map(
		(mode): PaletteItem => ({
			id: mode ?? "default",
			label:
				mode === undefined
					? `Default (${PERMISSION_MODE_LABELS[fallback]})`
					: PERMISSION_MODE_LABELS[mode],
			...(mode === current ? { detail: "current" } : {}),
		}),
	);
	return {
		label: "Permission mode",
		placeholder: "How far the worktree's agents go without asking",
		items: (query) => fuzzyMatch(query, items, ({ label }) => label),
		empty: () => "No such mode",
		accept: ({ id }) => accept(permissionMode.safeParse(id).data),
	};
};
