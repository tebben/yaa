import { errorMessage } from "@yaa/contracts/errors";
import type { IssueRef, IssueSummary } from "@yaa/contracts/issue-tracker";
import type { CreateWorktreeResult, Worktree } from "@yaa/contracts/projects";
import { coreSettings } from "@yaa/contracts/settings";
import { readBranchNaming } from "@yaa/contracts/worktree-name";
import * as z from "zod";
import type { CoreClient } from "../core-connection.ts";
import type { PaletteController } from "../palette/index.ts";
import type { IssueLookup } from "./issue-lookup.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import { legendPick } from "./state-legend.ts";
import {
	branchPick,
	finishPick,
	issueIdPick,
	namePick,
	permissionModePick,
	settledPick,
} from "./worktree-picks.ts";

type WorktreesOptions = {
	client: CoreClient;
	projects: ProjectsController;
	palette: PaletteController;
	lookupIssue: IssueLookup;
	// Brings the issue panel of a worktree just started from an issue into
	// view, so the issue is in sight from the start.
	showIssue(project: string, worktree: string): void;
	// A failure, keyed by what failed when a later success clears it.
	report(message: string, key?: string): void;
	clear(key: string): void;
};

const settings = z.object(coreSettings);

// A worktree on its way: the branch it is making, under its project.
export type Pending = { project: string; branch: string };

// Creating and finishing worktrees, by the palette's steps
// (docs/spec/02-worktrees.md). Core does the work; the tree shows what is
// under way until the project list comes back changed.
export const createWorktrees = ({
	client,
	projects,
	palette,
	lookupIssue,
	showIssue,
	report,
	clear,
}: WorktreesOptions) => {
	let defaultMode = coreSettings["agents.permissionMode"].parse(undefined);
	let creating = $state.raw<readonly Pending[]>([]);
	let finishing = $state.raw<ReadonlySet<string>>(new Set());

	const fail = (reason: unknown) =>
		report(`Worktrees: ${errorMessage(reason)}`);
	const readSettings = (values: Record<string, unknown>) => {
		const read = settings.parse(values);
		defaultMode = read["agents.permissionMode"];
	};
	client
		.request("settings.get", {})
		.then(({ values }) => readSettings(values), fail);
	client.subscribe("settings.changed", ({ values }) => readSettings(values));

	const find = (id: string) =>
		projects.projects.find((project) => project.id === id);

	// Shows the branch as under way until core answers, then opens the
	// worktree.
	const start = (
		project: string,
		branch: string,
		request: Promise<CreateWorktreeResult>,
		opened?: (worktree: string) => void,
	) => {
		const pending = { project, branch };
		const key = `worktree.create:${project}:${branch}`;
		creating = [...creating, pending];
		request
			.then(
				(result) => {
					if ("problem" in result) {
						report(result.problem, key);
						return;
					}
					clear(key);
					projects.go({ project, worktree: result.worktree.id });
					opened?.(result.worktree.id);
				},
				(reason: unknown) => report(`Worktrees: ${errorMessage(reason)}`, key),
			)
			.finally(() => {
				creating = creating.filter((item) => item !== pending);
			});
	};

	const create = (
		project: string,
		base: string,
		branch: string,
		checkout: boolean,
		issue?: IssueRef,
	) =>
		start(
			project,
			branch,
			client.request("worktrees.create", {
				project,
				branch: checkout ? "" : branch,
				base,
				...(issue === undefined ? {} : { issue }),
			}),
			issue === undefined
				? undefined
				: (worktree) => showIssue(project, worktree),
		);

	// Asks for the branch name, then creates the worktree from `base`. When
	// started from an issue on a project with automatic branch naming enabled,
	// a model writes the branch name from the issue's key, title and
	// description.
	const named = (
		project: string,
		base?: string,
		issue?: { tracker: string; detail: IssueSummary; autoBranch: boolean },
	) => {
		const found = find(project);
		if (found === undefined) return;
		const start = base ?? found.defaultBranch;
		const { detail } = issue ?? {};
		palette.pick(
			namePick({
				base: start,
				defaultBranch: found.defaultBranch,
				...(detail === undefined ? {} : { issueKey: detail.key }),
				...(issue?.autoBranch && detail !== undefined
					? {
							generate: async (hint: string) =>
								(
									await client.request("worktrees.generateName", {
										project,
										issue: {
											key: detail.key,
											title: detail.title,
											description: detail.description,
										},
										...(hint.trim() === "" ? {} : { hint }),
									})
								).name,
						}
					: {}),
				accept: (branch, checkout) =>
					create(
						project,
						start,
						branch,
						checkout,
						issue === undefined
							? undefined
							: {
									tracker: issue.tracker,
									key: issue.detail.key,
									title: issue.detail.title,
									url: issue.detail.url,
								},
					),
			}),
		);
	};

	const openForIssue = (
		project: string,
		tracker: string,
		detail: IssueSummary,
	) => {
		client.request("connectors.projectConfig", { project }).then((config) => {
			named(project, undefined, {
				tracker,
				detail,
				autoBranch: readBranchNaming(config.config).auto,
			});
		}, fail);
	};

	// The naming step for an issue the project's tracker has.
	const fromIssue = (project: string, detail: IssueSummary) => {
		Promise.all([
			client.request("connectors.resolveIssueTracker", { project }),
			client.request("connectors.projectConfig", { project }),
		]).then(([resolved, config]) => {
			if (resolved.match === null) {
				report("The project has no issue tracker");
				return;
			}
			named(project, undefined, {
				tracker: resolved.match.connector,
				detail,
				autoBranch: readBranchNaming(config.config).auto,
			});
		}, fail);
	};

	const reopen = (project: string, id: string, opened?: () => void) => {
		client.request("worktrees.reopen", { id }).then(({ problem }) => {
			if (problem !== undefined) {
				report(problem);
				return;
			}
			projects.go({ project, worktree: id });
			opened?.();
		}, fail);
	};

	return {
		get creating() {
			return creating;
		},
		isFinishing(id: string) {
			return finishing.has(id);
		},
		setDone(id: string, done: boolean) {
			client.request("worktrees.setDone", { id, done }).catch(fail);
		},
		clearError(id: string) {
			client.request("worktrees.clearError", { id }).catch(fail);
		},
		markRead(id: string) {
			client.request("worktrees.markRead", { id }).catch(fail);
		},
		pickPermissionMode({ id, permissionMode }: Worktree) {
			palette.pick(
				permissionModePick(permissionMode, defaultMode, (mode) => {
					client
						.request("worktrees.setPermissionMode", {
							id,
							...(mode === undefined ? {} : { mode }),
						})
						.catch(fail);
				}),
			);
		},
		// From a ref of origin, such as a change request's head, fetched into a
		// new local branch.
		createFromRef: (
			project: string,
			branch: string,
			ref: string,
			opened?: (worktree: string) => void,
		) =>
			start(
				project,
				branch,
				client.request("worktrees.createFromRef", { project, branch, ref }),
				opened,
			),
		createFromIssue: fromIssue,
		// By the id of an issue, typed.
		pickIssue(project: string) {
			palette.pick(
				issueIdPick((input) => {
					lookupIssue(project, input).then(
						({ issue, tracker }) => openForIssue(project, tracker, issue),
						fail,
					);
				}),
			);
		},
		// From the default branch.
		create: (project: string) => named(project),
		// From a branch picked first.
		createFrom(project: string) {
			const found = find(project);
			if (found === undefined) return;
			client
				.request("projects.branches", { id: project })
				.then(({ branches }) => {
					palette.pick(
						branchPick(branches, found.defaultBranch, (base) =>
							named(project, base),
						),
					);
				}, fail);
		},
		// Puts a settled worktree back in use and opens it.
		reopen,
		// Picks a settled worktree of any project to reopen.
		pickSettled() {
			palette.pick(settledPick(projects.projects, reopen));
		},
		// Lists what each state of a worktree looks like and means, the open
		// worktree's first.
		showStates() {
			const { worktree } = projects;
			palette.pick(legendPick(worktree && projects.stateOf(worktree.id)));
		},
		// Says what finishing would lose, then asks how far to go. The open
		// worktree gives way to the project's overview at once, while core
		// does the rest in the background.
		finish(project: string, id: string) {
			const found = find(project);
			const worktree = found?.worktrees.find((item) => item.id === id);
			if (found === undefined || worktree === undefined) return;
			client.request("worktrees.finishCheck", { id }).then((check) => {
				palette.pick(
					finishPick({
						branch: worktree.branch,
						defaultBranch: found.defaultBranch,
						settled: worktree.settled,
						check,
						accept(action, force) {
							finishing = new Set([...finishing, id]);
							if (projects.place?.worktree === id) projects.go({ project });
							const key = `worktree.finish:${id}`;
							client
								.request("worktrees.finish", { id, action, force })
								.then(
									({ problem }) => {
										if (problem === undefined) clear(key);
										else report(problem, key);
									},
									(reason: unknown) =>
										report(`Worktrees: ${errorMessage(reason)}`, key),
								)
								.finally(() => {
									const next = new Set(finishing);
									next.delete(id);
									finishing = next;
								});
						},
					}),
				);
			}, fail);
		},
	};
};

export type WorktreesController = ReturnType<typeof createWorktrees>;
