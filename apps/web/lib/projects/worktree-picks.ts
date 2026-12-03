import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import {
	PERMISSION_MODE_LABELS,
	type PermissionMode,
	permissionMode,
} from "@yaa/contracts/permission-modes";
import {
	type FinishAction,
	type FinishCheck,
	finishAction,
	type Project,
} from "@yaa/contracts/projects";
import {
	branchName,
	type NamingRules,
	worktreeName,
} from "@yaa/contracts/worktree-name";
import type { PaletteItem, PaletteSource } from "../palette/index.ts";

const plural = (count: number, one: string, many: string) =>
	`${count} ${count === 1 ? one : many}`;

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

// The new worktree's name, shown as the branch it makes while typing. When
// the typed text is itself a valid branch name and differs from the
// template's result, it is also offered as an exact branch name (first when
// it contains `/`). Starting from a branch other than the default one, an
// empty name checks that branch out instead (docs/spec/02-worktrees.md).
export const namePick = ({
	base,
	defaultBranch,
	rules,
	initialQuery,
	generate,
	accept,
}: {
	base: string;
	defaultBranch: string;
	rules: NamingRules;
	// The name to start from, such as an issue's key and title.
	initialQuery?: string;
	// A name from a description of the work.
	generate: (description: string) => Promise<string>;
	accept: (choice: { text: string; branch: string; exact: boolean }) => void;
}): PaletteSource => {
	const checkout = base !== defaultBranch;
	const result = (query: string) => worktreeName(query, rules);
	return {
		label: "New worktree",
		placeholder: checkout
			? `Name, ticket id or branch, or nothing to check out ${base}`
			: "Name, ticket id or branch",
		...(initialQuery === undefined ? {} : { initialQuery }),
		rewrite: { label: "a name", run: generate },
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
			const templated = result(query);
			const exact = branchName(query);
			const createItem: PaletteItem | undefined =
				"problem" in templated
					? undefined
					: {
							id: "create",
							label: templated.branch,
							mono: true,
							detail: `New branch from ${base}`,
						};
			const exactItem: PaletteItem | undefined =
				"problem" in exact ||
				(createItem !== undefined && exact.branch === createItem.label)
					? undefined
					: {
							id: "exact",
							label: exact.branch,
							mono: true,
							detail: `Exact branch from ${base}`,
						};
			const both =
				exactItem !== undefined &&
				createItem !== undefined &&
				exactItem.label.includes("/")
					? [exactItem, createItem]
					: [createItem, exactItem];
			return both.filter((item): item is PaletteItem => item !== undefined);
		},
		empty(query) {
			const name = result(query);
			return "problem" in name ? name.problem : "";
		},
		accept: ({ id, label }, query) =>
			accept({ text: query, branch: label, exact: id === "exact" }),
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

// The settled worktrees of every project, to reopen one.
export const settledPick = (
	projects: readonly Project[],
	accept: (project: string, worktree: string) => void,
): PaletteSource => {
	// The project of each settled worktree, by the worktree's id.
	const owners = new Map<string, string>();
	const items = projects.flatMap((project) =>
		project.worktrees.flatMap((worktree): PaletteItem[] => {
			if (!worktree.settled) return [];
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
		label: "Reopen settled worktree",
		placeholder: "Branch of a settled worktree",
		items: (query) => fuzzyMatch(query, items, ({ label }) => label),
		empty: () => "No settled worktrees",
		accept({ id }) {
			const project = owners.get(id);
			if (project !== undefined) accept(project, id);
		},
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

// What finishing this way loses; empty when nothing. Removing the folder
// loses its uncommitted changes, deleting the branch its unpushed commits.
const losses = (action: FinishAction, check: FinishCheck) => [
	...(action !== "settle" && check.changes > 0 ? ["uncommitted changes"] : []),
	...(action !== "settle" && action !== "remove" && check.unpushed > 0
		? ["unpushed commits"]
		: []),
];

// How far to finish a worktree, after what it would lose. When it would
// lose work, the choices that keep it come first, so Enter is safe; the
// ones that lose it say so and carry the override. A settled worktree is
// offered only the ways to remove it.
export const finishPick = ({
	branch,
	defaultBranch,
	settled,
	check,
	accept,
}: {
	branch: string;
	defaultBranch: string;
	settled: boolean;
	check: FinishCheck;
	accept: (action: FinishAction, force: boolean) => void;
}): PaletteSource => {
	const notes = [
		...(check.folder
			? []
			: ["The folder is gone already; finishing clears git's record of it."]),
		...(check.changes > 0
			? [
					`${plural(check.changes, "uncommitted change", "uncommitted changes")} in the folder.`,
				]
			: []),
		...(check.unpushed > 0
			? [
					`${plural(check.unpushed, "commit", "commits")} on ${branch} ${check.unpushed === 1 ? "is" : "are"} on no remote and not on ${defaultBranch}.`,
				]
			: []),
	];
	const label = (action: FinishAction, text: string) => {
		const lost = losses(action, check);
		return lost.length === 0
			? text
			: `${text}, losing the ${lost.join(" and ")}`;
	};
	const remote = check.remoteBranch?.split("/")[0];
	const removing: PaletteItem[] = [
		{
			id: "deleteBranch",
			label: label("deleteBranch", "Remove the folder and delete the branch"),
		},
		...(remote === undefined
			? []
			: [
					{
						id: "deleteRemote",
						label: label(
							"deleteRemote",
							`Remove the folder and delete the branch here and on ${remote}`,
						),
					},
				]),
		{
			id: "remove",
			label: label("remove", "Remove the folder, keep the branch"),
		},
	];
	const settle: PaletteItem[] = settled
		? []
		: [
				{
					id: "settle",
					label: "Settle it: keep the folder, branch and chats, stop what runs",
				},
			];
	const loses = check.changes > 0 || check.unpushed > 0;
	const items = loses
		? [...settle, ...removing.reverse()]
		: [...removing, ...settle];
	const title = settled ? `Remove ${branch}` : `Finish ${branch}`;
	return {
		label: title,
		placeholder: title,
		notes,
		items: (query) => fuzzyMatch(query, items, (item) => item.label),
		empty: () => "No matching choices",
		accept({ id }) {
			const action = finishAction.parse(id);
			accept(action, losses(action, check).length > 0);
		},
	};
};
