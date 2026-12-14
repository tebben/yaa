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
import {
	classifyGhError,
	ghFileUrl,
	ghLabelArgs,
	ghRepoArg,
	ghReviewPayload,
	ghUpdatedSince,
	parseGhAuthStatus,
	parseGhIssueCounts,
	parseGhIssueDetail,
	parseGhIssueDetails,
	parseGhIssueList,
	parseGhLabels,
	parseGhLogins,
	parseGhPullRequest,
	parseGhPullRequestList,
	parseGhReply,
	parseGhReviewComments,
	parseGhSubmittedReview,
	parseGhVersion,
	parseGhVisibility,
	resolveGhIssueId,
} from "./parsers.ts";

const MISSING =
	"GitHub CLI was not found. Install `gh` and make sure it is on the PATH yaa starts with.";

const PR_FIELDS = [
	"number",
	"title",
	"body",
	"state",
	"url",
	"author",
	"headRefName",
	"baseRefName",
	"headRefOid",
	"isCrossRepository",
	"headRepositoryOwner",
	"headRepository",
	"isDraft",
	"reviewDecision",
	"mergeable",
	"mergeStateStatus",
	"statusCheckRollup",
	"createdAt",
	"updatedAt",
].join(",");

const ISSUE_LIST_FIELDS = [
	"number",
	"title",
	"body",
	"state",
	"assignees",
	"author",
	"labels",
	"url",
].join(",");

const ISSUE_DETAIL_FIELDS = `${ISSUE_LIST_FIELDS},comments,createdAt,updatedAt`;

const REVIEW_THREADS_QUERY = `
query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviewThreads(first: 100) {
        nodes {
          id
          isResolved
          diffSide
          line
          originalLine
          startLine
          originalStartLine
          path
          comments(first: 50) {
            nodes {
              id
              databaseId
              author { login }
              body
              createdAt
              url
            }
          }
        }
      }
    }
  }
}
`;

const ISSUE_COUNTS_QUERY = `
query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    open: issues(states: OPEN) { totalCount }
    closed: issues(states: CLOSED) { totalCount }
  }
}
`;

export const createGhClient = (programs: PluginContext["programs"]) => {
	const installed = async () => {
		const path = await programs.find("gh");
		if (path === undefined) throw new ConnectorError("error", MISSING);
		return path;
	};

	const runGh = async (args: string[], input?: string): Promise<string> => {
		const bin = await installed();
		const { code, stdout, stderr } = await programs.run(bin, args, {
			env: { GH_PROMPT_DISABLED: "1", NO_COLOR: "1" },
			...(input === undefined ? {} : { input }),
		});
		if (code !== 0) throw classifyGhError(stderr, stdout);
		return stdout;
	};

	const hostFlag = (repo: RepoTarget) =>
		repo.host === "github.com" ? [] : ["--hostname", repo.host];

	const getPr = async (repo: RepoTarget, ref: string | number) => {
		const out = await runGh([
			"pr",
			"view",
			String(ref),
			"-R",
			ghRepoArg(repo),
			"--json",
			PR_FIELDS,
		]);
		return parseGhPullRequest(JSON.parse(out));
	};

	const getIssue = async (repo: RepoTarget, key: string) => {
		const out = await runGh([
			"issue",
			"view",
			resolveGhIssueId(key),
			"-R",
			ghRepoArg(repo),
			"--json",
			ISSUE_DETAIL_FIELDS,
		]);
		return parseGhIssueDetail(JSON.parse(out));
	};

	const sourceControl: Handlers<SourceControlProtocol> = {
		"sc.listRequests": async ({ repo, state, branch }) => {
			const args = [
				"pr",
				"list",
				"-R",
				ghRepoArg(repo),
				"--state",
				state,
				"--limit",
				"50",
				"--json",
				PR_FIELDS,
				...(branch === undefined ? [] : ["--head", branch]),
			];
			return { requests: parseGhPullRequestList(await runGh(args)) };
		},
		"sc.getRequest": async ({ repo, number, branch }) => {
			if (number === undefined && branch === undefined) {
				throw new ConnectorError("error", "Specify a PR number or branch");
			}
			if (number !== undefined) {
				try {
					return { request: await getPr(repo, number) };
				} catch (error) {
					if (error instanceof ConnectorError && error.kind === "not-found") {
						return { request: null };
					}
					throw error;
				}
			}
			const list = parseGhPullRequestList(
				await runGh([
					"pr",
					"list",
					"-R",
					ghRepoArg(repo),
					"--state",
					"all",
					"--head",
					branch ?? "",
					"--limit",
					"5",
					"--json",
					PR_FIELDS,
				]),
			);
			const found =
				list.find((pr) => pr.state === "open" || pr.state === "draft") ??
				list[0] ??
				null;
			return { request: found };
		},
		"sc.createRequest": async ({
			repo,
			title,
			description,
			sourceBranch,
			targetBranch,
			draft,
		}) => {
			const createdUrl = (
				await runGh(
					[
						"pr",
						"create",
						"-R",
						ghRepoArg(repo),
						"--title",
						title,
						"--body-file",
						"-",
						"--head",
						sourceBranch,
						"--base",
						targetBranch,
						...(draft ? ["--draft"] : []),
					],
					description,
				)
			).trim();
			const numberMatch = /\/pull\/(\d+)/.exec(createdUrl);
			return {
				request: await getPr(repo, numberMatch?.[1] ?? sourceBranch),
			};
		},
		"sc.markReady": async ({ repo, number }) => {
			await runGh(["pr", "ready", String(number), "-R", ghRepoArg(repo)]);
			return { request: await getPr(repo, number) };
		},
		"sc.mergeRequest": async ({ repo, number, method, headSha }) => {
			const methodFlag =
				method === "squash"
					? "--squash"
					: method === "rebase"
						? "--rebase"
						: "--merge";
			await runGh([
				"pr",
				"merge",
				String(number),
				"-R",
				ghRepoArg(repo),
				methodFlag,
				...(headSha === undefined || headSha === ""
					? []
					: ["--match-head-commit", headSha]),
			]);
			return { merged: true };
		},
		"sc.fileUrl": async (params) => ({ url: ghFileUrl(params) }),
		"sc.getJobLog": async ({ repo, jobId }) => {
			if (/^\d+$/.test(jobId)) {
				const log = await runGh([
					"api",
					...hostFlag(repo),
					`repos/${repo.fullPath}/actions/jobs/${jobId}/logs`,
				]);
				return { log };
			}
			const log = await runGh([
				"run",
				"view",
				"--job",
				jobId,
				"-R",
				ghRepoArg(repo),
				"--log",
			]);
			return { log };
		},
		"sc.getReviewComments": async ({ repo, number }) => {
			const out = await runGh([
				"api",
				"graphql",
				...hostFlag(repo),
				"-F",
				`owner=${repo.owner}`,
				"-F",
				`name=${repo.name}`,
				"-F",
				`number=${number}`,
				"-f",
				`query=${REVIEW_THREADS_QUERY}`,
			]);
			return { comments: parseGhReviewComments(out) };
		},
		"sc.submitReview": async ({ repo, number, ...review }) => ({
			...(await runGh(
				[
					"api",
					...hostFlag(repo),
					"--method",
					"POST",
					`repos/${repo.owner}/${repo.name}/pulls/${number}/reviews`,
					"--input",
					"-",
				],
				JSON.stringify(ghReviewPayload(review)),
			).then(parseGhSubmittedReview)),
			outcome: review.outcome,
		}),
		"sc.replyToThread": async ({ repo, number, commentId, threadId, body }) => {
			const out = await runGh([
				"api",
				...hostFlag(repo),
				"--method",
				"POST",
				`repos/${repo.owner}/${repo.name}/pulls/${number}/comments/${commentId}/replies`,
				"-f",
				`body=${body}`,
			]);
			return { comment: parseGhReply(out, threadId) };
		},
	};

	const labelsOf = async (repo: RepoTarget) =>
		parseGhLabels(
			await runGh([
				"label",
				"list",
				"-R",
				ghRepoArg(repo),
				"--limit",
				"500",
				"--json",
				"name",
			]),
		);
	const assigneesOf = async (repo: RepoTarget) =>
		parseGhLogins(
			await runGh([
				"api",
				...hostFlag(repo),
				"--paginate",
				`repos/${repo.owner}/${repo.name}/assignees`,
				"--jq",
				".[].login",
			]),
		);
	const target = (repo: RepoTarget | undefined) => {
		if (repo === undefined) {
			throw new ConnectorError(
				"error",
				"GitHub issues require a repository target",
			);
		}
		return repo;
	};

	const setState = async (
		repo: RepoTarget,
		key: string,
		state: "open" | "closed",
	) => {
		const resolved = resolveGhIssueId(key);
		await runGh([
			"issue",
			state === "closed" ? "close" : "reopen",
			resolved,
			"-R",
			ghRepoArg(repo),
		]);
		return getIssue(repo, resolved);
	};

	const issues: Handlers<GitIssuesProtocol> = {
		"issues.resolveId": ({ input }) => ({ key: resolveGhIssueId(input) }),
		"issues.createFields": async ({ repo }) => {
			const found = target(repo);
			const [visibility, labels, logins] = await Promise.all([
				runGh(["repo", "view", ghRepoArg(found), "--json", "visibility"]).then(
					parseGhVisibility,
				),
				labelsOf(found),
				assigneesOf(found),
			]);
			return {
				visibility,
				labels,
				assignees: logins.map((login) => ({ id: login, name: login })),
				fields: [],
			};
		},
		"issues.create": async ({ repo, title, body, labels, assignee }) => {
			const found = target(repo);
			const out = await runGh(
				[
					"issue",
					"create",
					"-R",
					ghRepoArg(found),
					"--title",
					title,
					"--body-file",
					"-",
					...labels.flatMap((label) => ["--label", label]),
					...(assignee === null ? [] : ["--assignee", assignee]),
				],
				body,
			);
			const number = createdIssueNumber(out);
			if (number === undefined) {
				throw new ConnectorError(
					"error",
					`GitHub created the issue but gave no link to it: ${out.trim()}`,
				);
			}
			return { issue: await getIssue(found, number) };
		},
		"issues.search": async ({ repo, query }) => ({
			issues: parseGhIssueList(
				await runGh([
					"issue",
					"list",
					"-R",
					ghRepoArg(target(repo)),
					"--state",
					"open",
					"--limit",
					"10",
					"--search",
					`${query} sort:created-desc`,
					"--json",
					ISSUE_LIST_FIELDS,
				]),
			),
		}),
		"issues.get": async ({ repo, key }) => ({
			issue: await getIssue(target(repo), key),
		}),
		"issues.changed": async ({ repo, since, limit }) => ({
			issues: parseGhIssueDetails(
				await runGh([
					"issue",
					"list",
					"-R",
					ghRepoArg(target(repo)),
					"--state",
					"all",
					"--limit",
					String(limit),
					"--search",
					ghUpdatedSince(since),
					"--json",
					ISSUE_DETAIL_FIELDS,
				]),
			),
		}),
		"issues.list": async ({ repo, state, query, label, assignee, author }) => {
			const args = [
				"issue",
				"list",
				"-R",
				ghRepoArg(repo),
				"--state",
				state,
				"--limit",
				"50",
				"--json",
				ISSUE_LIST_FIELDS,
				...(query ? ["--search", query] : []),
				...(label ? ["--label", label] : []),
				...(assignee ? ["--assignee", assignee] : []),
				...(author ? ["--author", author] : []),
			];
			const [listOut, countsOut] = await Promise.all([
				runGh(args),
				runGh([
					"api",
					"graphql",
					...hostFlag(repo),
					"-F",
					`owner=${repo.owner}`,
					"-F",
					`name=${repo.name}`,
					"-f",
					`query=${ISSUE_COUNTS_QUERY}`,
				]),
			]);
			return {
				issues: parseGhIssueList(listOut),
				counts: parseGhIssueCounts(countsOut),
			};
		},
		"issues.comment": async ({ repo: given, key, body }) => {
			const repo = target(given);
			const resolved = resolveGhIssueId(key);
			await runGh(
				[
					"issue",
					"comment",
					resolved,
					"-R",
					ghRepoArg(repo),
					"--body-file",
					"-",
				],
				body,
			);
			const updated = await getIssue(repo, resolved);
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
					`A GitHub issue is open or closed, not ${to}`,
				);
			}
			return { issue: await setState(target(repo), key, state) };
		},
		// GitHub asks nothing of a project, and the panel counts its issues.
		"issues.scope": async () => ({ choices: {}, open: null }),
		"issues.assigned": async ({ repo }) => ({
			issues: parseGhIssueList(
				await runGh([
					"issue",
					"list",
					"-R",
					ghRepoArg(target(repo)),
					"--state",
					"open",
					"--assignee",
					"@me",
					"--limit",
					"50",
					"--json",
					ISSUE_LIST_FIELDS,
				]),
			),
		}),
		"issues.assign": async ({ repo, key, assignee }) => {
			const resolved = resolveGhIssueId(key);
			const current = await getIssue(repo, resolved);
			const args = [
				"issue",
				"edit",
				resolved,
				"-R",
				ghRepoArg(repo),
				...(current.assignee !== null && current.assignee !== assignee
					? ["--remove-assignee", current.assignee]
					: []),
				...(assignee !== null ? ["--add-assignee", assignee] : []),
			];
			await runGh(args);
			return { issue: await getIssue(repo, resolved) };
		},
		"issues.edit": async ({ repo, key, title, description }) => {
			const resolved = resolveGhIssueId(key);
			await runGh(
				[
					"issue",
					"edit",
					resolved,
					"-R",
					ghRepoArg(repo),
					"--title",
					title,
					"--body-file",
					"-",
				],
				description,
			);
			return { issue: await getIssue(repo, resolved) };
		},
		"issues.labels": async ({ repo }) => ({ labels: await labelsOf(repo) }),
		"issues.setLabels": async ({ repo, key, labels }) => {
			const resolved = resolveGhIssueId(key);
			const changes = ghLabelArgs(
				(await getIssue(repo, resolved)).labels,
				labels,
			);
			if (changes.length > 0) {
				await runGh([
					"issue",
					"edit",
					resolved,
					"-R",
					ghRepoArg(repo),
					...changes,
				]);
			}
			return { issue: await getIssue(repo, resolved) };
		},
		"issues.assignees": async ({ repo }) => ({
			users: await assigneesOf(repo),
		}),
	};

	return {
		detect: (): Promise<Detection> =>
			programs.detect("gh", { parseVersion: parseGhVersion, missing: MISSING }),
		async authStatus() {
			const bin = await installed();
			const { stdout, stderr } = await programs.run(
				bin,
				["auth", "status", "--json", "hosts"],
				{ env: { GH_PROMPT_DISABLED: "1", NO_COLOR: "1" } },
			);
			return parseGhAuthStatus(stdout, stderr);
		},
		handlers: {
			...sourceControl,
			...issues,
		},
	};
};
