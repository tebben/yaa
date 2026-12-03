import { errorMessage } from "@yaa/contracts/errors";
import type { IssueRef, IssueSummary } from "@yaa/contracts/issue-tracker";
import type { CreateWorktreeResult, Worktree } from "@yaa/contracts/projects";
import { coreSettings } from "@yaa/contracts/settings";
import type { NamingRules } from "@yaa/contracts/worktree-name";
import * as z from "zod";
import type { CoreClient } from "../core-connection.ts";
import type { PaletteController } from "../palette/index.ts";
import type { IssueLookup } from "./issue-lookup.ts";
import type { ProjectsController } from "./projects.svelte.ts";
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
	report(message: string): void;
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
	report,
}: WorktreesOptions) => {
	let rules = $state.raw<NamingRules>({ template: "", ticketPrefix: "" });
	let defaultMode = coreSettings["agents.permissionMode"].parse(undefined);
	let creating = $state.raw<readonly Pending[]>([]);
	let finishing = $state.raw<ReadonlySet<string>>(new Set());

	const fail = (reason: unknown) =>
		report(`Worktrees: ${errorMessage(reason)}`);
	const readSettings = (values: Record<string, unknown>) => {
		const read = settings.parse(values);
		rules = {
			template: read["worktree.branchTemplate"],
			ticketPrefix: read["worktree.ticketPrefix"],
		};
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
		creating = [...creating, pending];
		request
			.then((result) => {
				if ("problem" in result) {
					report(result.problem);
					return;
				}
				projects.go({ project, worktree: result.worktree.id });
				opened?.(result.worktree.id);
			}, fail)
			.finally(() => {
				creating = creating.filter((item) => item !== pending);
			});
	};

	const create = (
		project: string,
		base: string,
		choice: { text: string; branch: string; exact: boolean },
		issue?: IssueRef,
	) =>
		start(
			project,
			choice.branch,
			client.request("worktrees.create", {
				project,
				text: choice.exact ? "" : choice.text,
				base,
				...(choice.exact ? { branch: choice.branch } : {}),
				...(issue === undefined ? {} : { issue }),
			}),
		);

	// Asks for the name, then creates the worktree from `base`. For an issue
	// the name starts as its key and title, and a model writing it reads the
	// issue's description too.
	const named = (
		project: string,
		base?: string,
		issue?: { tracker: string; detail: IssueSummary },
	) => {
		const found = find(project);
		if (found === undefined) return;
		const start = base ?? found.defaultBranch;
		const { detail } = issue ?? {};
		palette.pick(
			namePick({
				base: start,
				defaultBranch: found.defaultBranch,
				// An issue's key is complete: the prefix is for ids typed bare.
				rules: detail === undefined ? rules : { ...rules, ticketPrefix: "" },
				...(detail === undefined
					? {}
					: { initialQuery: `${detail.key} ${detail.title}` }),
				generate: async (description) =>
					(
						await client.request("worktrees.generateName", {
							description:
								detail === undefined || detail.description.trim() === ""
									? description
									: `${description}\n\n${detail.description}`,
						})
					).name,
				accept: (choice) =>
					create(
						project,
						start,
						choice,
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

	// The naming step for an issue the project's tracker has.
	const fromIssue = (project: string, detail: IssueSummary) => {
		client
			.request("connectors.resolveIssueTracker", { project })
			.then(({ match }) => {
				if (match === null) {
					report("The project has no issue tracker");
					return;
				}
				named(project, undefined, { tracker: match.connector, detail });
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
					lookupIssue(project, input, rules.ticketPrefix).then(
						({ issue, tracker }) =>
							named(project, undefined, { tracker, detail: issue }),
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
		// Says what finishing would lose, then asks how far to go. A finished
		// or settled worktree that was open gives way to the project's main
		// checkout.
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
							const wasOpen = projects.place?.worktree === id;
							client
								.request("worktrees.finish", { id, action, force })
								.then(({ problem }) => {
									if (problem !== undefined) report(problem);
									const main = found.worktrees[0];
									if (wasOpen && main && projects.worktree === undefined) {
										projects.go({ project, worktree: main.id });
									}
								}, fail)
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
