import type { Project, Worktree } from "@yaa/contracts/projects";
import { describe, expect, it } from "vitest";
import {
	filterTree,
	listedPlace,
	nextWorktree,
	stepWorktree,
} from "../project-tree.ts";

const worktree = (id: string, index: number, archived = false): Worktree => ({
	id,
	branch: `branch-${id}`,
	path: `/w/${id}`,
	index,
	archived,
});

const projects: Project[] = [
	{
		id: "p",
		name: "repo",
		path: "/repo",
		defaultBranch: "main",
		worktrees: [
			worktree("main", 0),
			worktree("old", 1, true),
			worktree("new", 2),
		],
	},
];

describe("searching the tree", () => {
	const named = (name: string, branches: string[]): Project => ({
		id: name,
		name,
		path: `/${name}`,
		defaultBranch: "main",
		worktrees: branches.map((branch, index) => ({
			...worktree(branch, index),
			branch,
		})),
	});
	const listed = [named("parser-playground", ["main", "search", "theme"])];
	const branchesOf = (query: string) =>
		filterTree(query, listed).flatMap(({ worktrees }) =>
			worktrees.map(({ branch }) => branch),
		);

	it("keeps every worktree of a project whose name holds the query", () => {
		expect(branchesOf("playg")).toEqual(["main", "search", "theme"]);
	});

	it("keeps only the matching worktrees when the name matches as spread characters", () => {
		expect(branchesOf("sear")).toEqual(["search"]);
		expect(filterTree("pgnd", listed)[0]?.worktrees).toEqual([]);
	});

	it("drops a project that nothing matches", () => {
		expect(filterTree("zzz", listed)).toEqual([]);
	});
});

describe("archived worktrees in the tree", () => {
	it("stand apart from the graph, and searching finds them", () => {
		expect(filterTree("", projects)).toEqual([
			{
				project: projects[0],
				worktrees: [worktree("main", 0), worktree("new", 2)],
				archived: [worktree("old", 1, true)],
			},
		]);
		expect(filterTree("branch-old", projects)[0]?.archived).toEqual([
			worktree("old", 1, true),
		]);
	});

	it("are skipped when moving through the tree, and not restored as a place", () => {
		const at = { project: "p", worktree: "main" };
		expect(stepWorktree(projects, at, 1)).toEqual({
			project: "p",
			worktree: "new",
		});
		expect(nextWorktree(projects, at, () => true)?.worktree).toBe("new");
		expect(listedPlace(projects, { project: "p", worktree: "old" })).toBe(
			undefined,
		);
		expect(listedPlace(projects, { project: "p", worktree: "new" })).toEqual({
			project: "p",
			worktree: "new",
		});
	});
});
