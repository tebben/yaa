import {
	createdIssueNumber,
	type GitIssuesProtocol,
	openOrClosed,
} from "@yaa/contracts/issue-tracker";
import type { Handlers } from "@yaa/contracts/server";
import type {
	RepoTarget,
	SourceControlProtocol,
} from "@yaa/contracts/source-control";
import {
	ConnectorError,
	type Detection,
	type PluginContext,
} from "@yaa/plugin-api";
import * as z from "zod";
import {
	classifyGlabError,
	glabBulkPublish,
	glabChangedQuery,
	glabDraftNote,
	glabFileUrl,
	glabRepoArg,
	parseGlabAuthStatus,
	parseGlabDiffRefs,
	parseGlabDiscussions,
	parseGlabIssueCounts,
	parseGlabIssueDetail,
	parseGlabIssueItems,
	parseGlabIssueList,
	parseGlabIssueSummary,
	parseGlabLabels,
	parseGlabMergeRequest,
	parseGlabMergeRequestList,
	parseGlabPipelineJobs,
	parseGlabReply,
	parseGlabUsernames,
	parseGlabVersion,
	parseGlabVisibility,
	recordedOutcome,
	resolveGlabIssueId,
} from "./parsers.ts";

const MISSING =
	"GitLab CLI was not found. Install `glab` and make sure it is on the PATH yaa starts with.";

const GLAB_ENV = {
	GLAB_CHECK_UPDATE: "false",
	NO_COLOR: "1",
} as const;

const usernameSchema = z.object({ username: z.string() });

export const createGlabClient = (programs: PluginContext["programs"]) => {
	const installed = async () => {
		const path = await programs.find("glab");
		if (path === undefined) throw new ConnectorError("error", MISSING);
		return path;
	};

	const runGlab = async (
		args: string[],
		options?: { input?: string; host?: string },
	): Promise<string> => {
		const bin = await installed();
		const { code, stdout, stderr } = await programs.run(bin, args, {
			env: {
				...GLAB_ENV,
				...(options?.host === undefined ? {} : { GITLAB_HOST: options.host }),
			},
			...(options?.input === undefined ? {} : { input: options.input }),
		});
		if (code !== 0) throw classifyGlabError(stderr, stdout);
		return stdout;
	};

	const encodedProject = (repo: RepoTarget) =>
		encodeURIComponent(repo.fullPath);

	const getMr = async (repo: RepoTarget, ref: string | number) => {
		const rawMr = JSON.parse(
			await runGlab(
				[
					"mr",
					"view",
					String(ref),
					"-R",
					glabRepoArg(repo),
					"--output",
					"json",
				],
				{ host: repo.host },
			),
		);
		const iid = z.object({ iid: z.number().int().positive() }).parse(rawMr).iid;
		const [jobs, approvals] = await Promise.all([
			runGlab(
				[
					"ci",
					"get",
					"--merge-request",
					String(iid),
					"--with-job-details",
					"-R",
					glabRepoArg(repo),
					"--output",
					"json",
				],
				{ host: repo.host },
			)
				.then((out) => parseGlabPipelineJobs(JSON.parse(out)))
				.catch(() => undefined),
			runGlab(
				[
					"api",
					"--hostname",
					repo.host,
					`projects/${encodedProject(repo)}/merge_requests/${iid}/approvals`,
				],
				{ host: repo.host },
			)
				.then((out) => JSON.parse(out))
				.catch(() => undefined),
		]);
		return parseGlabMergeRequest(rawMr, {
			...(jobs === undefined ? {} : { jobs }),
			...(approvals === undefined ? {} : { approvals }),
		});
	};

	const getIssue = async (repo: RepoTarget, key: string) => {
		const iid = resolveGlabIssueId(key);
		const [rawIssue, notesOut] = await Promise.all([
			runGlab(
				["issue", "view", iid, "-R", glabRepoArg(repo), "--output", "json"],
				{ host: repo.host },
			),
			runGlab(
				[
					"api",
					"--hostname",
					repo.host,
					`projects/${encodedProject(repo)}/issues/${iid}/notes?per_page=100`,
				],
				{ host: repo.host },
			).catch(() => "[]"),
		]);
		return parseGlabIssueDetail(JSON.parse(rawIssue), notesOut);
	};

	const sourceControl: Handlers<SourceControlProtocol> = {
		"sc.listRequests": async ({ repo, state, branch }) => {
			const args = [
				"mr",
				"list",
				"-R",
				glabRepoArg(repo),
				"--output",
				"json",
				"-P",
				"50",
				...(state === "all" ? ["--all"] : []),
				...(branch === undefined ? [] : ["--source-branch", branch]),
			];
			return {
				requests: parseGlabMergeRequestList(
					await runGlab(args, { host: repo.host }),
				),
			};
		},
		"sc.getRequest": async ({ repo, number, branch }) => {
			if (number === undefined && branch === undefined) {
				throw new ConnectorError("error", "Specify an MR number or branch");
			}
			if (number !== undefined) {
				try {
					return { request: await getMr(repo, number) };
				} catch (error) {
					if (error instanceof ConnectorError && error.kind === "not-found") {
						return { request: null };
					}
					throw error;
				}
			}
			const list = parseGlabMergeRequestList(
				await runGlab(
					[
						"mr",
						"list",
						"-R",
						glabRepoArg(repo),
						"--all",
						"--source-branch",
						branch ?? "",
						"--output",
						"json",
						"-P",
						"5",
					],
					{ host: repo.host },
				),
			);
			const target =
				list.find((mr) => mr.state === "open" || mr.state === "draft") ??
				list[0];
			if (target === undefined) return { request: null };
			return { request: await getMr(repo, target.number) };
		},
		"sc.createRequest": async ({
			repo,
			title,
			description,
			sourceBranch,
			targetBranch,
			draft,
		}) => {
			await runGlab(
				[
					"mr",
					"create",
					"-R",
					glabRepoArg(repo),
					"--title",
					title,
					"--description-file",
					"-",
					"--source-branch",
					sourceBranch,
					"--target-branch",
					targetBranch,
					"--push=false",
					"--no-editor",
					"--yes",
					...(draft ? ["--draft"] : []),
				],
				{ input: description, host: repo.host },
			);
			return { request: await getMr(repo, sourceBranch) };
		},
		"sc.markReady": async ({ repo, number }) => {
			await runGlab(
				[
					"mr",
					"update",
					String(number),
					"-R",
					glabRepoArg(repo),
					"--ready",
					"--yes",
				],
				{ host: repo.host },
			);
			return { request: await getMr(repo, number) };
		},
		"sc.mergeRequest": async ({ repo, number, method, headSha }) => {
			const args = [
				"mr",
				"merge",
				String(number),
				"-R",
				glabRepoArg(repo),
				"--auto-merge=false",
				"--yes",
				...(method === "squash" ? ["--squash"] : []),
				...(method === "rebase" ? ["--rebase"] : []),
				...(headSha === undefined || headSha === "" ? [] : ["--sha", headSha]),
			];
			await runGlab(args, { host: repo.host });
			return { merged: true };
		},
		"sc.fileUrl": async (params) => ({ url: glabFileUrl(params) }),
		"sc.getJobLog": async ({ repo, jobId }) => {
			const log = await runGlab(
				[
					"api",
					"--hostname",
					repo.host,
					`projects/${encodedProject(repo)}/jobs/${encodeURIComponent(jobId)}/trace`,
				],
				{ host: repo.host },
			);
			return { log };
		},
		"sc.getReviewComments": async ({ repo, number }) => {
			const out = await runGlab(
				[
					"api",
					"--hostname",
					repo.host,
					`projects/${encodedProject(repo)}/merge_requests/${number}/discussions?per_page=100`,
				],
				{ host: repo.host },
			);
			return { comments: parseGlabDiscussions(out) };
		},
		// Comments go in as draft notes and are published together, with the
		// summary and the reviewer state, as GitLab's own review does.
		"sc.submitReview": async ({ repo, number, outcome, body, comments }) => {
			const request = `projects/${encodedProject(repo)}/merge_requests/${number}`;
			const api = (path: string, payload?: object) =>
				runGlab(
					[
						"api",
						"--hostname",
						repo.host,
						...(payload === undefined ? [] : ["--method", "POST"]),
						path,
						...(payload === undefined
							? []
							: ["--header", "Content-Type: application/json", "--input", "-"]),
					],
					{
						host: repo.host,
						...(payload === undefined
							? {}
							: { input: JSON.stringify(payload) }),
					},
				);
			const refs = parseGlabDiffRefs(await api(request));
			for (const comment of comments) {
				await api(`${request}/draft_notes`, glabDraftNote(comment, refs));
			}
			await api(
				`${request}/draft_notes/bulk_publish`,
				glabBulkPublish(outcome, body),
			);
			if (outcome === "approve") await api(`${request}/approve`, {});
			if (outcome !== "requestChanges") return { url: refs.url, outcome };
			const account = usernameSchema.parse(JSON.parse(await api("user")));
			return {
				url: refs.url,
				outcome: recordedOutcome(
					await api(`${request}/reviewers`),
					account.username,
				),
			};
		},
		"sc.replyToThread": async ({ repo, number, threadId, body }) => {
			if (threadId === undefined) {
				throw new ConnectorError(
					"error",
					"A GitLab reply needs its discussion",
				);
			}
			const out = await runGlab(
				[
					"api",
					"--hostname",
					repo.host,
					"--method",
					"POST",
					`projects/${encodedProject(repo)}/merge_requests/${number}/discussions/${threadId}/notes`,
					"--field",
					`body=${body}`,
				],
				{ host: repo.host },
			);
			// The reply's place is its thread's, which the note does not repeat.
			return {
				comment: parseGlabReply(out, threadId, {
					path: "",
					side: "new",
					startLine: 1,
					endLine: 1,
				}),
			};
		},
	};

	const projectApi = (repo: RepoTarget, path: string) =>
		runGlab(
			[
				"api",
				"--hostname",
				repo.host,
				`projects/${encodedProject(repo)}${path}`,
			],
			{ host: repo.host },
		);
	const labelsOf = async (repo: RepoTarget) =>
		parseGlabLabels(await projectApi(repo, "/labels?per_page=100"));
	const usernamesOf = async (repo: RepoTarget) =>
		parseGlabUsernames(await projectApi(repo, "/users?per_page=100"));
	const target = (repo: RepoTarget | undefined) => {
		if (repo === undefined) {
			throw new ConnectorError(
				"error",
				"GitLab issues require a repository target",
			);
		}
		return repo;
	};

	const setState = async (
		repo: RepoTarget,
		key: string,
		state: "open" | "closed",
	) => {
		const iid = resolveGlabIssueId(key);
		await runGlab(
			[
				"issue",
				state === "closed" ? "close" : "reopen",
				iid,
				"-R",
				glabRepoArg(repo),
			],
			{ host: repo.host },
		);
		return getIssue(repo, iid);
	};

	const issues: Handlers<GitIssuesProtocol> = {
		"issues.resolveId": ({ input }) => ({ key: resolveGlabIssueId(input) }),
		"issues.get": async ({ repo, key }) => ({
			issue: await getIssue(target(repo), key),
		}),
		"issues.changed": async ({ repo, since, limit }) => {
			const found = target(repo);
			const items = parseGlabIssueItems(
				await projectApi(found, glabChangedQuery(since, limit)),
			);
			return {
				issues: await Promise.all(
					items.map(async (raw) => {
						const { key } = parseGlabIssueSummary(raw);
						const notes = await projectApi(
							found,
							`/issues/${key}/notes?per_page=100`,
						);
						return parseGlabIssueDetail(raw, notes);
					}),
				),
			};
		},
		"issues.createFields": async ({ repo }) => {
			const found = target(repo);
			const [visibility, labels, usernames] = await Promise.all([
				projectApi(found, "").then(parseGlabVisibility),
				labelsOf(found),
				usernamesOf(found),
			]);
			return {
				visibility,
				labels,
				assignees: usernames.map((name) => ({ id: name, name })),
				fields: [],
			};
		},
		"issues.create": async ({ repo, title, body, labels, assignee }) => {
			const found = target(repo);
			const out = await runGlab(
				[
					"issue",
					"create",
					"-R",
					glabRepoArg(found),
					"--title",
					title,
					"--description-file",
					"-",
					...labels.flatMap((label) => ["--label", label]),
					...(assignee === null ? [] : ["--assignee", assignee]),
					"--yes",
				],
				{ input: body, host: found.host },
			);
			const iid = createdIssueNumber(out);
			if (iid === undefined) {
				throw new ConnectorError(
					"error",
					`GitLab created the issue but gave no link to it: ${out.trim()}`,
				);
			}
			return { issue: await getIssue(found, iid) };
		},
		// glab lists the newest first and only open issues unless told.
		"issues.search": async ({ repo, query }) => {
			const found = target(repo);
			return {
				issues: parseGlabIssueList(
					await runGlab(
						[
							"issue",
							"list",
							"-R",
							glabRepoArg(found),
							"--output",
							"json",
							"-P",
							"10",
							"--search",
							query,
							"--in",
							"title,description",
						],
						{ host: found.host },
					),
				),
			};
		},
		"issues.list": async ({ repo, state, query, label, assignee, author }) => {
			const args = [
				"issue",
				"list",
				"-R",
				glabRepoArg(repo),
				"--output",
				"json",
				"-P",
				"50",
				...(state === "closed"
					? ["--closed"]
					: state === "all"
						? ["--all"]
						: []),
				...(query ? ["--search", query] : []),
				...(label ? ["--label", label] : []),
				...(assignee ? ["--assignee", assignee] : []),
				...(author ? ["--author", author] : []),
			];
			const [listOut, statsOut] = await Promise.all([
				runGlab(args, { host: repo.host }),
				runGlab(
					[
						"api",
						"--hostname",
						repo.host,
						`projects/${encodedProject(repo)}/issues_statistics`,
					],
					{ host: repo.host },
				),
			]);
			return {
				issues: parseGlabIssueList(listOut),
				counts: parseGlabIssueCounts(statsOut),
			};
		},
		"issues.comment": async ({ repo: given, key, body }) => {
			const repo = target(given);
			const iid = resolveGlabIssueId(key);
			await runGlab(["issue", "note", iid, "-R", glabRepoArg(repo)], {
				input: body,
				host: repo.host,
			});
			const updated = await getIssue(repo, iid);
			const comment = updated.comments.at(-1);
			if (comment === undefined) {
				throw new ConnectorError(
					"error",
					"Comment posted but could not read it",
				);
			}
			return { comment };
		},
		"issues.setState": async ({ repo, key, state }) => ({
			issue: await setState(repo, key, state),
		}),
		"issues.move": async ({ repo, key, to }) => {
			const state = openOrClosed(to);
			if (state === undefined) {
				throw new ConnectorError(
					"error",
					`A GitLab issue is open or closed, not ${to}`,
				);
			}
			return { issue: await setState(target(repo), key, state) };
		},
		// GitLab asks nothing of a project, and the panel counts its issues.
		"issues.scope": async () => ({ choices: {}, open: null }),
		// glab lists the newest first and only open issues unless told.
		"issues.assigned": async ({ repo }) => {
			const found = target(repo);
			return {
				issues: parseGlabIssueList(
					await runGlab(
						[
							"issue",
							"list",
							"-R",
							glabRepoArg(found),
							"--output",
							"json",
							"-P",
							"50",
							"--assignee=@me",
						],
						{ host: found.host },
					),
				),
			};
		},
		"issues.assign": async ({ repo, key, assignee }) => {
			const iid = resolveGlabIssueId(key);
			await runGlab(
				[
					"issue",
					"update",
					iid,
					"-R",
					glabRepoArg(repo),
					...(assignee === null ? ["--unassign"] : ["--assignee", assignee]),
				],
				{ host: repo.host },
			);
			return { issue: await getIssue(repo, iid) };
		},
		"issues.edit": async ({ repo, key, title, description }) => {
			const iid = resolveGlabIssueId(key);
			await runGlab(
				[
					"issue",
					"update",
					iid,
					"-R",
					glabRepoArg(repo),
					"--title",
					title,
					"--description-file",
					"-",
				],
				{ input: description, host: repo.host },
			);
			return { issue: await getIssue(repo, iid) };
		},
		"issues.labels": async ({ repo }) => ({ labels: await labelsOf(repo) }),
		// The API replaces the whole set; a label name has no comma in GitLab.
		"issues.setLabels": async ({ repo, key, labels }) => {
			const iid = resolveGlabIssueId(key);
			await runGlab(
				[
					"api",
					"--hostname",
					repo.host,
					"--method",
					"PUT",
					`projects/${encodedProject(repo)}/issues/${iid}`,
					"--field",
					`labels=${labels.join(",")}`,
				],
				{ host: repo.host },
			);
			return { issue: await getIssue(repo, iid) };
		},
		"issues.assignees": async ({ repo }) => ({
			users: await usernamesOf(repo),
		}),
	};

	return {
		detect: (): Promise<Detection> =>
			programs.detect("glab", {
				parseVersion: parseGlabVersion,
				missing: MISSING,
				env: GLAB_ENV,
			}),
		async authStatus() {
			const bin = await installed();
			const { stdout, stderr } = await programs.run(
				bin,
				["auth", "status", "--all", "--output", "json"],
				{ env: GLAB_ENV },
			);
			const status = parseGlabAuthStatus(stdout, stderr);
			if (
				status.state === "connected" &&
				status.account === undefined &&
				status.hosts !== undefined
			) {
				const primary = status.hosts.find((h) => h.state === "connected");
				if (primary !== undefined) {
					const userOut = await runGlab(
						["api", "--hostname", primary.host, "user"],
						{
							host: primary.host,
						},
					).catch(() => undefined);
					if (userOut !== undefined) {
						const parsed = usernameSchema.safeParse(JSON.parse(userOut));
						if (parsed.success) {
							return {
								...status,
								account: parsed.data.username,
								hosts: status.hosts.map((h) =>
									h.host === primary.host
										? { ...h, account: parsed.data.username }
										: h,
								),
							};
						}
					}
				}
			}
			return status;
		},
		handlers: {
			...sourceControl,
			...issues,
		},
	};
};
