import {
	type GitIssuesProtocol,
	type IssueComment,
	type IssueDetail,
	type IssueSummary,
	openOrClosed,
} from "@yaa/contracts/issue-tracker";
import type { Handlers } from "@yaa/contracts/server";
import type {
	ChangeRequest,
	CheckJob,
	ReviewComment,
	SourceControlProtocol,
} from "@yaa/contracts/source-control";
import { ConnectorError } from "@yaa/plugin-api";
import { changedSince } from "./changed.ts";
import { matchesWords } from "./similar.ts";

type StoredRequest = Omit<ChangeRequest, "checks"> & {
	mode: "failing-search" | "passing-immediate" | "passing-progressive";
};

const SEARCH_FAIL_LOG = [
	"RUN  v5.1.1 /demo/parser-playground",
	"",
	" ❯ tests/search.test.ts (2)",
	"   ✓ matches exact substring 3ms",
	"   × ranks case-insensitive matches first 8ms",
	"     AssertionError: expected [ 'alpha', 'Beta' ] to deeply equal [ 'Beta', 'alpha' ]",
	"       at src/lib/search.ts:2:16",
	"",
	"Test Files  1 failed (1)",
	"     Tests  1 failed | 1 passed (2)",
].join("\n");

const progressiveChecks = (
	mode: StoredRequest["mode"],
	createdAt: number,
	now: number,
	number: number,
): CheckJob[] => {
	const urlBase = `https://demo.local/demo/parser-playground/pull/${number}/checks`;
	if (mode === "passing-immediate") {
		return [
			{
				id: `${number}-build`,
				name: "build",
				workflow: "CI",
				status: "passed",
				durationSeconds: 4,
				startedAt: createdAt,
				completedAt: createdAt + 4000,
				url: `${urlBase}/build`,
				hasLog: false,
			},
			{
				id: `${number}-lint`,
				name: "lint",
				workflow: "CI",
				status: "passed",
				durationSeconds: 2,
				startedAt: createdAt,
				completedAt: createdAt + 2000,
				url: `${urlBase}/lint`,
				hasLog: false,
			},
		];
	}
	const elapsed = Math.max(0, now - createdAt);
	if (elapsed < 1500) {
		return [
			{
				id: `${number}-build`,
				name: "build",
				workflow: "CI",
				status: "running",
				startedAt: createdAt,
				url: `${urlBase}/build`,
				hasLog: false,
			},
			{
				id: `${number}-lint`,
				name: "lint",
				workflow: "CI",
				status: "queued",
				url: `${urlBase}/lint`,
				hasLog: false,
			},
			{
				id: `${number}-unit`,
				name: "unit-tests",
				workflow: "CI",
				status: "queued",
				url: `${urlBase}/unit-tests`,
				hasLog: false,
			},
		];
	}
	if (elapsed < 3000) {
		return [
			{
				id: `${number}-build`,
				name: "build",
				workflow: "CI",
				status: "passed",
				durationSeconds: 2,
				startedAt: createdAt,
				completedAt: createdAt + 1500,
				url: `${urlBase}/build`,
				hasLog: false,
			},
			{
				id: `${number}-lint`,
				name: "lint",
				workflow: "CI",
				status: "running",
				startedAt: createdAt + 1500,
				url: `${urlBase}/lint`,
				hasLog: false,
			},
			{
				id: `${number}-unit`,
				name: "unit-tests",
				workflow: "CI",
				status: "running",
				startedAt: createdAt + 1500,
				url: `${urlBase}/unit-tests`,
				hasLog: false,
			},
		];
	}
	const failed = mode === "failing-search";
	return [
		{
			id: `${number}-build`,
			name: "build",
			workflow: "CI",
			status: "passed",
			durationSeconds: 2,
			startedAt: createdAt,
			completedAt: createdAt + 1500,
			url: `${urlBase}/build`,
			hasLog: false,
		},
		{
			id: `${number}-lint`,
			name: "lint",
			workflow: "CI",
			status: "passed",
			durationSeconds: 1,
			startedAt: createdAt + 1500,
			completedAt: createdAt + 2500,
			url: `${urlBase}/lint`,
			hasLog: false,
		},
		{
			id: `${number}-unit`,
			name: "unit-tests",
			workflow: "CI",
			status: failed ? "failed" : "passed",
			durationSeconds: 3,
			startedAt: createdAt + 1500,
			completedAt: createdAt + 3000,
			url: `${urlBase}/unit-tests`,
			hasLog: failed,
		},
	];
};

const toSummary = ({
	comments: _comments,
	createdAt: _created,
	updatedAt: _updated,
	...summary
}: IssueDetail): IssueSummary => summary;

// Who the fake connector is signed in as.
export const ACCOUNT = "demo-user";

// The repository's labels and the people its issues can be given to.
const LABELS = ["bug", "docs", "enhancement", "search", "theme", "ux"];
const PEOPLE = [ACCOUNT, "ann", "bo"];

// The commit a branch points at on the repository's remote, as a host knows
// it once the branch is pushed; undefined when the remote lacks it.
export type HeadOf = (
	remoteUrl: string,
	branch: string,
) => Promise<string | undefined>;

// A request made in the demo carries the head of its pushed branch, as a
// host's does, read again when it merges, so finishing a merged worktree
// sees its commits merged (docs/spec/02-worktrees.md).
export const createScriptedStore = (
	now: () => number = Date.now,
	headOf: HeadOf = async () => undefined,
) => {
	const startedAt = now();
	let nextNumber = 13;
	let nextCommentId = 10;

	const requests = new Map<number, StoredRequest>([
		[
			11,
			{
				number: 11,
				title: "docs: capture ideas for parser playground",
				description: "Collects notes for upcoming language-server work.",
				state: "open",
				url: "https://demo.local/demo/parser-playground/pull/11",
				author: "ann",
				sourceBranch: "feature/ideas",
				targetBranch: "main",
				fetchRef: "pull/11/head",
				headSha: "1111111111111111111111111111111111111111",
				reviewState: "approved",
				mergeability: "mergeable",
				canMerge: true,
				createdAt: startedAt - 86_400_000,
				updatedAt: startedAt - 3_600_000,
				mode: "passing-immediate",
			},
		],
		[
			12,
			{
				number: 12,
				title: "feat: case-insensitive line search",
				description: "Closes DEMO-1\n\nAdds line filtering with case folding.",
				state: "open",
				url: "https://demo.local/demo/parser-playground/pull/12",
				author: "demo-user",
				sourceBranch: "search",
				targetBranch: "main",
				fetchRef: "pull/12/head",
				headSha: "1111111111111111111111111111111111111112",
				reviewState: "changes-requested",
				mergeability: "blocked",
				canMerge: false,
				createdAt: startedAt,
				updatedAt: startedAt,
				mode: "failing-search",
			},
		],
	]);

	const reviewComments = new Map<number, ReviewComment[]>([
		[
			12,
			[
				{
					id: "rc-1",
					threadId: "thread-1",
					author: "ann",
					body: "Trim the query before lower-casing so trailing spaces still match.",
					path: "src/lib/search.ts",
					side: "new",
					startLine: 1,
					endLine: 2,
					resolved: false,
					createdAt: startedAt - 120_000,
					url: "https://demo.local/demo/parser-playground/pull/12#discussion_r1",
				},
				{
					id: "rc-2",
					threadId: "thread-2",
					author: "ann",
					body: "Keep the greeting punctuation consistent with main.",
					path: "src/lib/greet.ts",
					side: "new",
					startLine: 1,
					endLine: 3,
					resolved: false,
					createdAt: startedAt - 60_000,
					url: "https://demo.local/demo/parser-playground/pull/12#discussion_r2",
				},
			],
		],
	]);

	const issues = new Map<string, IssueDetail>([
		[
			"DEMO-1",
			{
				key: "DEMO-1",
				title: "Support case-insensitive search",
				description:
					"Line search in `src/lib/search.ts` should match regardless of letter case.",
				state: "open",
				stateCategory: "in-progress",
				assignee: "demo-user",
				author: "ann",
				labels: ["enhancement", "search"],
				url: "https://demo.local/demo/parser-playground/issues/1",
				comments: [
					{
						id: "ic-1",
						author: "ann",
						body: "Let's make sure empty queries still behave predictably.",
						createdAt: startedAt - 7_200_000,
					},
				],
				createdAt: startedAt - 86_400_000,
				updatedAt: startedAt - 7_200_000,
			},
		],
		[
			"DEMO-2",
			{
				key: "DEMO-2",
				title: "Handle empty config lines",
				description: "Skip blank lines when parsing `config.toml`.",
				state: "open",
				stateCategory: "todo",
				assignee: null,
				author: "demo-user",
				labels: ["bug"],
				url: "https://demo.local/demo/parser-playground/issues/2",
				comments: [],
				createdAt: startedAt - 43_200_000,
				updatedAt: startedAt - 43_200_000,
			},
		],
		[
			"DEMO-3",
			{
				key: "DEMO-3",
				title: "Document pipeline steps",
				description: "Add short notes to `docs/guide.md`.",
				state: "open",
				stateCategory: "todo",
				assignee: "ann",
				author: "ann",
				labels: ["docs"],
				url: "https://demo.local/demo/parser-playground/issues/3",
				comments: [],
				createdAt: startedAt - 21_600_000,
				updatedAt: startedAt - 21_600_000,
			},
		],
		[
			"DEMO-4",
			{
				key: "DEMO-4",
				title: "Update default accent colour",
				description:
					"Switch placeholder stylesheet accent from rebeccapurple to teal.",
				state: "closed",
				stateCategory: "done",
				assignee: "demo-user",
				author: "demo-user",
				labels: ["theme"],
				url: "https://demo.local/demo/parser-playground/issues/4",
				comments: [
					{
						id: "ic-2",
						author: "demo-user",
						body: "Ready on the theme branch.",
						createdAt: startedAt - 3_600_000,
					},
				],
				createdAt: startedAt - 172_800_000,
				updatedAt: startedAt - 3_600_000,
			},
		],
	]);

	const findIssue = (key: string): IssueDetail => {
		const found = issues.get(key) ?? issues.get(key.toUpperCase());
		if (found === undefined) {
			throw new ConnectorError("not-found", `Issue ${key} not found`);
		}
		return found;
	};

	const setState = (key: string, state: "open" | "closed") => {
		const found = findIssue(key);
		found.state = state;
		found.stateCategory = state === "closed" ? "done" : "todo";
		found.updatedAt = now();
		return found;
	};

	const hydrate = (stored: StoredRequest): ChangeRequest => {
		const { mode, ...rest } = stored;
		return {
			...rest,
			checks: progressiveChecks(mode, stored.createdAt, now(), stored.number),
		};
	};

	const findRequest = (number?: number, branch?: string) => {
		if (number !== undefined) return requests.get(number);
		if (branch === undefined) return undefined;
		const matching = [...requests.values()].filter(
			(req) => req.sourceBranch === branch,
		);
		return (
			matching.find((req) => req.state === "open" || req.state === "draft") ??
			matching.at(-1)
		);
	};

	const sourceControlHandlers: Handlers<SourceControlProtocol> = {
		"sc.listRequests": ({ state, branch }) => {
			const list = [...requests.values()]
				.filter((req) =>
					state === "open"
						? req.state === "open" || req.state === "draft"
						: true,
				)
				.filter((req) => branch === undefined || req.sourceBranch === branch)
				.sort((a, b) => b.number - a.number)
				.map(hydrate);
			return { requests: list };
		},
		"sc.getRequest": ({ number, branch }) => {
			const found = findRequest(number, branch);
			return { request: found === undefined ? null : hydrate(found) };
		},
		"sc.createRequest": async ({
			repo,
			title,
			description,
			sourceBranch,
			targetBranch,
			draft,
		}) => {
			const head = await headOf(repo.remoteUrl, sourceBranch);
			const number = nextNumber++;
			const current = now();
			const created: StoredRequest = {
				number,
				title,
				description,
				state: draft ? "draft" : "open",
				url: `https://demo.local/demo/parser-playground/pull/${number}`,
				author: "demo-user",
				sourceBranch,
				targetBranch,
				fetchRef: `pull/${number}/head`,
				headSha: head ?? `deadbeef000000000000000000000000000000${number}`,
				reviewState: "none",
				mergeability: "mergeable",
				canMerge: !draft,
				createdAt: current,
				updatedAt: current,
				mode: "passing-progressive",
			};
			requests.set(number, created);
			return { request: hydrate(created) };
		},
		"sc.markReady": ({ number }) => {
			const found = requests.get(number);
			if (found === undefined) {
				throw new ConnectorError(
					"not-found",
					`Pull request #${number} not found`,
				);
			}
			found.state = "open";
			found.canMerge = found.mergeability === "mergeable";
			found.updatedAt = now();
			return { request: hydrate(found) };
		},
		"sc.mergeRequest": async ({ repo, number }) => {
			const found = requests.get(number);
			if (found === undefined) {
				throw new ConnectorError(
					"not-found",
					`Pull request #${number} not found`,
				);
			}
			// What merges is what was pushed last.
			found.headSha =
				(await headOf(repo.remoteUrl, found.sourceBranch)) ?? found.headSha;
			found.state = "merged";
			found.canMerge = false;
			found.updatedAt = now();
			return { merged: true };
		},
		"sc.getJobLog": ({ number, jobId }) => {
			if (number === 12 && jobId === "12-unit") {
				return { log: SEARCH_FAIL_LOG };
			}
			const found = requests.get(number);
			if (found === undefined) {
				throw new ConnectorError(
					"not-found",
					`Pull request #${number} not found`,
				);
			}
			return { log: `Job ${jobId} finished cleanly.` };
		},
		"sc.fileUrl": ({ commit, path, startLine, endLine }) => ({
			url: `https://demo.local/demo/parser-playground/blob/${commit}/${path}#L${startLine}-L${endLine}`,
		}),
		"sc.getReviewComments": ({ number }) => ({
			comments: reviewComments.get(number) ?? [],
		}),
		// The review's comments join the request's as the signed-in user's.
		"sc.submitReview": ({ number, outcome, comments }) => {
			const found = requests.get(number);
			if (found === undefined) {
				throw new ConnectorError(
					"not-found",
					`Pull request #${number} not found`,
				);
			}
			if (found.author === ACCOUNT && outcome !== "comment") {
				throw new ConnectorError(
					"error",
					"Can not approve or request changes on your own pull request",
				);
			}
			const review = nextCommentId++;
			const posted = comments.map(
				(comment): ReviewComment => ({
					id: `rc-${nextCommentId++}`,
					threadId: `thread-${review}-${comment.path}-${comment.endLine}`,
					author: ACCOUNT,
					body: comment.body,
					path: comment.path,
					side: comment.side,
					startLine: comment.startLine,
					endLine: comment.endLine,
					resolved: false,
					createdAt: now(),
				}),
			);
			reviewComments.set(number, [
				...(reviewComments.get(number) ?? []),
				...posted,
			]);
			return { url: `${found.url}#pullrequestreview-${review}`, outcome };
		},
		"sc.replyToThread": ({ number, commentId, threadId, body }) => {
			const thread = reviewComments.get(number) ?? [];
			const answered = thread.find((comment) => comment.id === commentId);
			if (answered === undefined) {
				throw new ConnectorError("not-found", `No comment ${commentId}`);
			}
			const comment: ReviewComment = {
				...answered,
				id: `rc-${nextCommentId++}`,
				threadId: threadId ?? answered.threadId ?? answered.id,
				author: ACCOUNT,
				body,
				createdAt: now(),
			};
			reviewComments.set(number, [...thread, comment]);
			return { comment };
		},
	};

	const issueHandlers: Handlers<GitIssuesProtocol> = {
		"issues.resolveId": ({ input, prefix }) => {
			const trimmed = input.trim();
			if (trimmed === "") {
				throw new ConnectorError("not-found", "Enter an issue key or number");
			}
			if (/^\d+$/.test(trimmed)) {
				const resolvedPrefix = prefix !== "" ? prefix : "DEMO-";
				return { key: `${resolvedPrefix}${trimmed}` };
			}
			const upper = trimmed.toUpperCase();
			if (issues.has(upper)) return { key: upper };
			return { key: trimmed };
		},
		"issues.get": ({ key }) => ({ issue: findIssue(key) }),
		"issues.changed": ({ since, limit }) => ({
			issues: changedSince(issues.values(), since, limit),
		}),
		"issues.list": ({ state, query, label, assignee, author }) => {
			const all = [...issues.values()];
			const needle = query?.trim().toLowerCase() ?? "";
			const filtered = all
				.filter((item) => (state === "all" ? true : item.state === state))
				.filter((item) =>
					needle === ""
						? true
						: item.key.toLowerCase().includes(needle) ||
							item.title.toLowerCase().includes(needle) ||
							item.description.toLowerCase().includes(needle),
				)
				.filter((item) =>
					label === undefined ? true : item.labels.includes(label),
				)
				.filter((item) =>
					assignee === undefined ? true : item.assignee === assignee,
				)
				.filter((item) =>
					author === undefined ? true : item.author === author,
				)
				.map(toSummary);
			return {
				issues: filtered,
				counts: {
					open: all.filter((item) => item.state === "open").length,
					closed: all.filter((item) => item.state === "closed").length,
				},
			};
		},
		"issues.comment": ({ key, body }) => {
			const found = findIssue(key);
			const current = now();
			const comment: IssueComment = {
				id: `ic-${nextCommentId++}`,
				author: "demo-user",
				body,
				createdAt: current,
			};
			found.comments = [...found.comments, comment];
			found.updatedAt = current;
			return { comment };
		},
		"issues.setState": ({ key, state }) => ({ issue: setState(key, state) }),
		"issues.move": ({ key, to }) => {
			const state = openOrClosed(to);
			if (state === undefined) {
				throw new ConnectorError(
					"error",
					`An issue is open or closed, not ${to}`,
				);
			}
			return { issue: setState(key, state) };
		},
		"issues.scope": () => ({
			choices: {},
			open: [...issues.values()].filter(({ state }) => state === "open").length,
		}),
		"issues.assigned": () => ({
			issues: [...issues.values()]
				.filter((item) => item.assignee === ACCOUNT && item.state === "open")
				.sort((a, b) => b.createdAt - a.createdAt)
				.slice(0, 50),
		}),
		"issues.assign": ({ key, assignee }) => {
			const found = findIssue(key);
			found.assignee = assignee;
			found.updatedAt = now();
			return { issue: found };
		},
		"issues.edit": ({ key, title, description }) => {
			const found = findIssue(key);
			found.title = title;
			found.description = description;
			found.updatedAt = now();
			return { issue: found };
		},
		// Public, so the demo shows the Public chip.
		"issues.createFields": () => ({
			visibility: "public",
			labels: LABELS,
			assignees: PEOPLE.map((login) => ({ id: login, name: login })),
			fields: [],
		}),
		"issues.create": ({ title, body, labels, assignee }) => {
			const number =
				Math.max(
					0,
					...[...issues.keys()].map((key) => Number(key.replace(/^DEMO-/, ""))),
				) + 1;
			const current = now();
			const created: IssueDetail = {
				key: `DEMO-${number}`,
				title,
				description: body,
				state: "open",
				stateCategory: "todo",
				assignee,
				author: ACCOUNT,
				labels: labels.filter((label) => LABELS.includes(label)),
				url: `https://demo.local/demo/parser-playground/issues/${number}`,
				comments: [],
				createdAt: current,
				updatedAt: current,
			};
			issues.set(created.key, created);
			return { issue: toSummary(created) };
		},
		"issues.search": ({ query }) => ({
			issues: [...issues.values()]
				.filter(
					(item) =>
						item.state === "open" &&
						matchesWords(query, item.title, item.description),
				)
				.sort((a, b) => b.createdAt - a.createdAt)
				.slice(0, 10)
				.map(toSummary),
		}),
		"issues.labels": () => ({ labels: LABELS }),
		"issues.setLabels": ({ key, labels }) => {
			const found = findIssue(key);
			found.labels = labels;
			found.updatedAt = now();
			return { issue: found };
		},
		"issues.assignees": () => ({ users: PEOPLE }),
	};

	return {
		...sourceControlHandlers,
		...issueHandlers,
	};
};
