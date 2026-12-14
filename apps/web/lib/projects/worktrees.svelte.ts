import { errorMessage } from "@yaa/contracts/errors";
import type { IssueRef, IssueSummary } from "@yaa/contracts/issue-tracker";
import type { Worktree } from "@yaa/contracts/projects";
import { coreSettings } from "@yaa/contracts/settings";
import { readBranchNaming } from "@yaa/contracts/worktree-name";
import * as z from "zod";
import type { CoreClient } from "../core-connection.ts";
import type { PaletteController } from "../palette/index.ts";
import { createTimeout } from "../shell/timeout.svelte.ts";
import type { IssueLookup } from "./issue-lookup.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import { refNotice } from "./ref-notice.ts";
import { legendPick } from "./state-legend.ts";
import { createWorktreeEnd } from "./worktree-end.svelte.ts";
import {
	archivedPick,
	branchPick,
	foundPick,
	issueIdPick,
	namePick,
	permissionModePick,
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

// How long the footer says where a worktree was found.
const NOTICE_MS = 10_000;

// Creating worktrees by the palette's steps, and archiving, restoring and
// deleting them (docs/spec/02-worktrees.md). Core does the work; the tree
// shows what is under way until the project list comes back changed.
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
	// What the footer says, for a while, about a worktree that was found
	// rather than made.
	let notice = $state.raw<string>();
	const forgetNotice = createTimeout(() => {
		notice = undefined;
	});
	const tell = (text: string | undefined) => {
		if (text === undefined) return;
		notice = text;
		forgetNotice.start(NOTICE_MS);
	};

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

	// Opens a listed worktree, restoring an archived one first.
	const open = (
		project: string,
		worktree: Worktree,
		opened?: (worktree: string) => void,
	) => {
		if (worktree.archived) {
			restore(project, worktree.id, () => opened?.(worktree.id));
			return;
		}
		projects.go({ project, worktree: worktree.id });
		opened?.(worktree.id);
	};

	// Shows the branch as under way until core answers, then opens the
	// worktree.
	const start = <Found extends { worktree: Worktree }>(
		project: string,
		branch: string,
		request: Promise<Found | { problem: string }>,
		opened?: (worktree: string) => void,
		then?: (found: Found) => void,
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
					open(project, result.worktree, opened);
					then?.(result);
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

	const adopt = (project: string, path: string) => {
		const key = `worktree.adopt:${path}`;
		client.request("worktrees.adopt", { project, path }).then((result) => {
			if ("problem" in result) {
				report(result.problem, key);
				return;
			}
			clear(key);
			open(result.project, result.worktree);
			tell(`Added the worktree at ${result.worktree.path}`);
		}, fail);
	};

	const restore = (project: string, id: string, opened?: () => void) => {
		client.request("worktrees.restore", { id }).then(({ problem }) => {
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
		// Archiving and deleting.
		end: createWorktreeEnd({
			client,
			projects,
			restore: (project, id) => restore(project, id),
			report,
			clear,
		}),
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
		// The worktree of a change request's branch, whose head is a ref of
		// origin: where git has the branch already, or a new one.
		forRef: (
			project: string,
			branch: string,
			ref: string,
			opened?: (worktree: string) => void,
		) =>
			start(
				project,
				branch,
				client.request("worktrees.forRef", { project, branch, ref }),
				opened,
				(found) => tell(refNotice(found)),
			),
		// Lists a worktree made outside yaa: one git has of the project, or the
		// one holding a folder picked with the system's picker.
		pickFound(project: string) {
			client.request("worktrees.found", { project }).then(({ worktrees }) => {
				palette.pick(
					foundPick(worktrees, (path) => {
						if (path !== undefined) {
							adopt(project, path);
							return;
						}
						client.request("dialog.pickFolder", {}).then(({ path }) => {
							if (path !== null) adopt(project, path);
						}, fail);
					}),
				);
			}, fail);
		},
		// What the footer says about a worktree that was found.
		get notice() {
			return notice;
		},
		holdNotice: forgetNotice.hold,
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
		// Puts an archived worktree back in use and opens it.
		restore,
		// Picks an archived worktree of any project to restore.
		pickArchived() {
			palette.pick(
				archivedPick(projects.projects, (project, id) => restore(project, id)),
			);
		},
		// Lists what each state of a worktree looks like and means, the open
		// worktree's first.
		showStates() {
			const { worktree } = projects;
			palette.pick(legendPick(worktree && projects.stateOf(worktree.id)));
		},
	};
};

export type WorktreesController = ReturnType<typeof createWorktrees>;
