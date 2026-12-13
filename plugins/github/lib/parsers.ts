import {
	type IssueDetail,
	type IssueSummary,
	type IssueVisibility,
	issueVisibility,
} from "@yaa/contracts/issue-tracker";
import type {
	ChangeRequest,
	ChangeRequestState,
	CheckJob,
	CheckStatus,
	DraftReviewComment,
	Mergeability,
	RepoTarget,
	ReviewComment,
	ReviewOutcome,
	ReviewState,
} from "@yaa/contracts/source-control";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type ConnectorHost,
	hostsAuthStatus,
} from "@yaa/plugin-api";
import * as z from "zod";

const SIGN_IN = {
	preferred: "github.com",
	how: "Sign in with `gh auth login` in a terminal.",
};

export const parseGhVersion = (stdout: string): string | undefined => {
	const match = /^gh version ([^\s]+)/m.exec(stdout.trim());
	return match?.[1];
};

const ghHostEntry = z.object({
	state: z.string(),
	active: z.boolean().optional(),
	login: z.string().optional(),
	error: z.string().optional(),
});

const ghAuthJson = z.object({
	hosts: z.record(z.string(), z.array(ghHostEntry)),
});

export const parseGhAuthStatus = (
	stdout: string,
	stderr: string,
): ConnectorAuthStatus => {
	try {
		const raw = JSON.parse(stdout);
		const parsed = ghAuthJson.safeParse(raw);
		if (parsed.success) {
			const hosts: ConnectorHost[] = [];
			for (const [host, entries] of Object.entries(parsed.data.hosts)) {
				const primary = entries.find((e) => e.active) ?? entries[0];
				if (primary === undefined) continue;
				if (primary.state === "success") {
					hosts.push({
						host,
						state: "connected",
						...(primary.login === undefined ? {} : { account: primary.login }),
					});
				} else {
					hosts.push({
						host,
						state: "error",
						...(primary.login === undefined ? {} : { account: primary.login }),
						problem: primary.error ?? primary.state,
					});
				}
			}
			return hostsAuthStatus(hosts, SIGN_IN);
		}
	} catch {
		// Fall back to text parsing for older `gh` versions.
	}
	const combined = `${stdout}\n${stderr}`;
	if (/not logged into any/i.test(combined)) {
		return hostsAuthStatus([], SIGN_IN);
	}
	const accountMatch = /Logged in to ([^\s]+) account ([^\s(]+)/i.exec(
		combined,
	);
	return hostsAuthStatus(
		accountMatch?.[1] && accountMatch[2]
			? [
					{
						host: accountMatch[1],
						account: accountMatch[2],
						state: "connected",
					},
				]
			: [],
		SIGN_IN,
	);
};

export const classifyGhError = (
	stderr: string,
	stdout: string,
): ConnectorError => {
	const detail = (stderr || stdout).trim() || "gh command failed";
	if (
		/rate limit|secondary rate limit|HTTP 429|API rate limit exceeded/i.test(
			detail,
		)
	) {
		return new ConnectorError("rate-limit", detail, 60_000);
	}
	if (
		/not logged into|gh auth login|HTTP 401|Bad credentials|token.*expired|authentication/i.test(
			detail,
		)
	) {
		return new ConnectorError("auth", detail);
	}
	if (/HTTP 404|Could not resolve to|not found/i.test(detail)) {
		return new ConnectorError("not-found", detail);
	}
	return new ConnectorError("error", detail);
};

export const ghRepoArg = (repo: RepoTarget): string =>
	repo.host === "github.com" ? repo.fullPath : `${repo.host}/${repo.fullPath}`;

// A permalink to a file's lines at a commit: `#L4` for one, `#L4-L9` for more.
export const ghFileUrl = ({
	repo,
	commit,
	path,
	startLine,
	endLine,
}: {
	repo: RepoTarget;
	commit: string;
	path: string;
	startLine: number;
	endLine: number;
}): string =>
	`https://${repo.host}/${repo.fullPath}/blob/${commit}/${encodeURI(path)}#L${startLine}${endLine > startLine ? `-L${endLine}` : ""}`;

const timestamp = (iso: string | null | undefined): number | undefined => {
	if (!iso) return undefined;
	const ms = Date.parse(iso);
	return Number.isNaN(ms) ? undefined : ms;
};

const ghCheckItem = z.object({
	__typename: z.string().optional(),
	name: z.string().optional(),
	context: z.string().optional(),
	workflowName: z.string().optional(),
	status: z.string().optional(),
	conclusion: z.string().nullable().optional(),
	state: z.string().optional(),
	startedAt: z.string().nullable().optional(),
	completedAt: z.string().nullable().optional(),
	detailsUrl: z.string().nullable().optional(),
	targetUrl: z.string().nullable().optional(),
});

const jobIdFromUrl = (url: string | undefined): string | undefined => {
	if (url === undefined) return undefined;
	const match = /\/(?:actions\/)?runs\/\d+\/jobs?\/(\d+)/.exec(url);
	return match?.[1];
};

const mapCheckStatus = (item: z.infer<typeof ghCheckItem>): CheckStatus => {
	if (item.__typename === "StatusContext" || item.state !== undefined) {
		switch (item.state?.toUpperCase()) {
			case "SUCCESS":
				return "passed";
			case "FAILURE":
			case "ERROR":
				return "failed";
			default:
				return "running";
		}
	}
	switch (item.status?.toUpperCase()) {
		case "QUEUED":
		case "PENDING":
		case "WAITING":
		case "REQUESTED":
			return "queued";
		case "IN_PROGRESS":
			return "running";
		case "COMPLETED":
			switch (item.conclusion?.toUpperCase()) {
				case "SUCCESS":
				case "NEUTRAL":
					return "passed";
				case "SKIPPED":
					return "skipped";
				case "CANCELLED":
				case "STALE":
					return "cancelled";
				default:
					return "failed";
			}
		default:
			return "queued";
	}
};

const mapChecks = (items: readonly z.infer<typeof ghCheckItem>[]): CheckJob[] =>
	items.map((item, index) => {
		const url = item.detailsUrl ?? item.targetUrl ?? undefined;
		const extractedId = jobIdFromUrl(url);
		const status = mapCheckStatus(item);
		const startedAt = timestamp(item.startedAt);
		const completedAt = timestamp(item.completedAt);
		const durationSeconds =
			startedAt !== undefined &&
			completedAt !== undefined &&
			completedAt >= startedAt
				? Math.round((completedAt - startedAt) / 1000)
				: undefined;
		const name = item.name ?? item.context ?? `check-${index + 1}`;
		return {
			id: extractedId ?? `${name}-${index}`,
			name,
			...(item.workflowName ? { workflow: item.workflowName } : {}),
			status,
			...(durationSeconds === undefined ? {} : { durationSeconds }),
			...(startedAt === undefined ? {} : { startedAt }),
			...(completedAt === undefined ? {} : { completedAt }),
			...(url === undefined ? {} : { url }),
			hasLog: status === "failed" && extractedId !== undefined,
		};
	});

const ghPrJson = z.object({
	number: z.number().int().positive(),
	title: z.string(),
	body: z.string().nullable().optional(),
	state: z.string(),
	url: z.string(),
	author: z.object({ login: z.string() }).nullable().optional(),
	headRefName: z.string(),
	baseRefName: z.string(),
	headRefOid: z.string().optional(),
	isCrossRepository: z.boolean().optional(),
	headRepositoryOwner: z.object({ login: z.string() }).nullable().optional(),
	headRepository: z.object({ name: z.string() }).nullable().optional(),
	isDraft: z.boolean().optional(),
	reviewDecision: z.string().nullable().optional(),
	mergeable: z.string().optional(),
	mergeStateStatus: z.string().optional(),
	statusCheckRollup: z.array(ghCheckItem).nullable().optional(),
	createdAt: z.string(),
	updatedAt: z.string(),
});

const mapPrState = (rawState: string, isDraft: boolean): ChangeRequestState => {
	switch (rawState.toUpperCase()) {
		case "MERGED":
			return "merged";
		case "CLOSED":
			return "closed";
		default:
			return isDraft ? "draft" : "open";
	}
};

const mapReviewState = (decision: string | null | undefined): ReviewState => {
	switch (decision?.toUpperCase()) {
		case "APPROVED":
			return "approved";
		case "CHANGES_REQUESTED":
			return "changes-requested";
		case "REVIEW_REQUIRED":
			return "pending";
		default:
			return "none";
	}
};

const mapMergeability = (
	mergeable: string | undefined,
	mergeStateStatus: string | undefined,
	state: ChangeRequestState,
): { mergeability: Mergeability; canMerge: boolean } => {
	if (state === "merged" || state === "closed") {
		return { mergeability: "unknown", canMerge: false };
	}
	if (mergeable === "CONFLICTING" || mergeStateStatus === "DIRTY") {
		return { mergeability: "conflicting", canMerge: false };
	}
	if (mergeable === "UNKNOWN") {
		return { mergeability: "checking", canMerge: false };
	}
	if (
		mergeStateStatus === "BLOCKED" ||
		mergeStateStatus === "BEHIND" ||
		state === "draft"
	) {
		return { mergeability: "blocked", canMerge: false };
	}
	if (
		mergeStateStatus === "CLEAN" ||
		mergeStateStatus === "HAS_HOOKS" ||
		mergeStateStatus === "UNSTABLE" ||
		mergeable === "MERGEABLE"
	) {
		return { mergeability: "mergeable", canMerge: state === "open" };
	}
	return { mergeability: "unknown", canMerge: false };
};

export const parseGhPullRequest = (raw: unknown): ChangeRequest => {
	const pr = ghPrJson.parse(raw);
	const state = mapPrState(pr.state, pr.isDraft === true);
	const { mergeability, canMerge } = mapMergeability(
		pr.mergeable,
		pr.mergeStateStatus,
		state,
	);
	const sourceRepo =
		pr.isCrossRepository &&
		pr.headRepositoryOwner?.login &&
		pr.headRepository?.name
			? `${pr.headRepositoryOwner.login}/${pr.headRepository.name}`
			: undefined;
	return {
		number: pr.number,
		title: pr.title,
		description: pr.body ?? "",
		state,
		url: pr.url,
		author: pr.author?.login ?? "unknown",
		sourceBranch: pr.headRefName,
		targetBranch: pr.baseRefName,
		...(sourceRepo === undefined ? {} : { sourceRepo }),
		fetchRef: `pull/${pr.number}/head`,
		headSha: pr.headRefOid ?? "",
		reviewState: mapReviewState(pr.reviewDecision),
		mergeability,
		canMerge,
		checks: mapChecks(pr.statusCheckRollup ?? []),
		createdAt: timestamp(pr.createdAt) ?? 0,
		updatedAt: timestamp(pr.updatedAt) ?? 0,
	};
};

export const parseGhPullRequestList = (stdout: string): ChangeRequest[] =>
	z.array(ghPrJson).parse(JSON.parse(stdout)).map(parseGhPullRequest);

const ghReviewThreadsResponse = z.object({
	data: z.object({
		repository: z
			.object({
				pullRequest: z
					.object({
						reviewThreads: z.object({
							nodes: z.array(
								z.object({
									id: z.string(),
									isResolved: z.boolean(),
									diffSide: z.string().nullable().optional(),
									line: z.number().int().nullable().optional(),
									originalLine: z.number().int().nullable().optional(),
									startLine: z.number().int().nullable().optional(),
									originalStartLine: z.number().int().nullable().optional(),
									path: z.string(),
									comments: z.object({
										nodes: z.array(
											z.object({
												id: z.string(),
												databaseId: z.number().nullable().optional(),
												author: z
													.object({ login: z.string() })
													.nullable()
													.optional(),
												body: z.string(),
												createdAt: z.string(),
												url: z.string().optional(),
											}),
										),
									}),
								}),
							),
						}),
					})
					.nullable(),
			})
			.nullable(),
	}),
});

export const parseGhReviewComments = (stdout: string): ReviewComment[] => {
	const parsed = ghReviewThreadsResponse.parse(JSON.parse(stdout));
	const threads =
		parsed.data.repository?.pullRequest?.reviewThreads.nodes ?? [];
	return threads.flatMap((thread) => {
		const end = thread.line ?? thread.originalLine ?? 1;
		const start = thread.startLine ?? thread.originalStartLine ?? end;
		const side = thread.diffSide === "LEFT" ? "old" : "new";
		return thread.comments.nodes.map((comment) => ({
			id:
				comment.databaseId === undefined || comment.databaseId === null
					? comment.id
					: String(comment.databaseId),
			threadId: thread.id,
			author: comment.author?.login ?? "unknown",
			body: comment.body,
			path: thread.path,
			side,
			startLine: Math.max(1, Math.min(start, end)),
			endLine: Math.max(1, Math.max(start, end)),
			resolved: thread.isResolved,
			createdAt: timestamp(comment.createdAt) ?? 0,
			...(comment.url === undefined ? {} : { url: comment.url }),
		}));
	});
};

const ghCommentJson = z.object({
	id: z.string().optional(),
	author: z.object({ login: z.string() }).nullable().optional(),
	body: z.string(),
	createdAt: z.string(),
	url: z.string().optional(),
});

const ghIssueJson = z.object({
	number: z.number().int().positive(),
	title: z.string(),
	body: z.string().nullable().optional(),
	state: z.string(),
	assignees: z.array(z.object({ login: z.string() })).default([]),
	author: z.object({ login: z.string() }).nullable().optional(),
	labels: z.array(z.object({ name: z.string() })).default([]),
	url: z.string(),
	comments: z.array(ghCommentJson).optional(),
	createdAt: z.string().optional(),
	updatedAt: z.string().optional(),
});

export const parseGhIssueSummary = (raw: unknown): IssueSummary => {
	const issue = ghIssueJson.parse(raw);
	const closed = issue.state.toUpperCase() === "CLOSED";
	return {
		key: String(issue.number),
		title: issue.title,
		description: issue.body ?? "",
		state: closed ? "closed" : "open",
		stateCategory: closed ? "done" : "todo",
		assignee: issue.assignees[0]?.login ?? null,
		author: issue.author?.login ?? "unknown",
		labels: issue.labels.map((l) => l.name),
		url: issue.url,
	};
};

export const parseGhIssueDetail = (raw: unknown): IssueDetail => {
	const issue = ghIssueJson.parse(raw);
	const summary = parseGhIssueSummary(issue);
	return {
		...summary,
		comments: (issue.comments ?? []).map((c, idx) => ({
			id: c.id ?? String(idx + 1),
			author: c.author?.login ?? "unknown",
			body: c.body,
			createdAt: timestamp(c.createdAt) ?? 0,
			...(c.url === undefined ? {} : { url: c.url }),
		})),
		createdAt: timestamp(issue.createdAt) ?? 0,
		updatedAt: timestamp(issue.updatedAt) ?? 0,
	};
};

export const parseGhIssueList = (stdout: string): IssueSummary[] =>
	z.array(ghIssueJson).parse(JSON.parse(stdout)).map(parseGhIssueSummary);

// `gh issue list` with the detail fields, comments included.
export const parseGhIssueDetails = (stdout: string): IssueDetail[] =>
	z.array(z.unknown()).parse(JSON.parse(stdout)).map(parseGhIssueDetail);

// GitHub search's qualifier for issues changed at or after a time.
export const ghUpdatedSince = (since: number | null): string =>
	since === null
		? "sort:updated-asc"
		: `sort:updated-asc updated:>=${new Date(since).toISOString().replace(/\.\d{3}Z$/, "Z")}`;

const ghIssueCountsResponse = z.object({
	data: z.object({
		repository: z
			.object({
				open: z.object({ totalCount: z.number().int().nonnegative() }),
				closed: z.object({ totalCount: z.number().int().nonnegative() }),
			})
			.nullable(),
	}),
});

export const parseGhIssueCounts = (
	stdout: string,
): { open: number; closed: number } => {
	const parsed = ghIssueCountsResponse.parse(JSON.parse(stdout));
	const repo = parsed.data.repository;
	return repo === null
		? { open: 0, closed: 0 }
		: { open: repo.open.totalCount, closed: repo.closed.totalCount };
};

// `gh label list --json name`: the repository's label names.
export const parseGhLabels = (stdout: string): string[] =>
	z
		.array(z.object({ name: z.string() }))
		.parse(JSON.parse(stdout))
		.map(({ name }) => name);

// `gh api …/assignees --jq '.[].login'`: one login a line, pages joined.
export const parseGhLogins = (stdout: string): string[] =>
	stdout
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "");

// `gh repo view --json visibility`: PUBLIC, PRIVATE or INTERNAL.
export const parseGhVisibility = (stdout: string): IssueVisibility =>
	issueVisibility.parse(
		z
			.object({ visibility: z.string() })
			.parse(JSON.parse(stdout))
			.visibility.toLowerCase(),
	);

// The `gh issue edit` flags that turn the issue's labels into `wanted`; gh
// only adds and removes, so it is told the difference.
export const ghLabelArgs = (
	current: readonly string[],
	wanted: readonly string[],
): string[] => [
	...wanted
		.filter((label) => !current.includes(label))
		.flatMap((label) => ["--add-label", label]),
	...current
		.filter((label) => !wanted.includes(label))
		.flatMap((label) => ["--remove-label", label]),
];

export const resolveGhIssueId = (input: string): string => {
	const cleaned = input.trim().replace(/^#/, "");
	if (!/^\d+$/.test(cleaned)) {
		throw new ConnectorError(
			"not-found",
			`Expected a GitHub issue number, got "${input}"`,
		);
	}
	return cleaned;
};

const GH_EVENTS = {
	comment: "COMMENT",
	approve: "APPROVE",
	requestChanges: "REQUEST_CHANGES",
} as const;

// The body of the REST call that posts one review with its comments.
export const ghReviewPayload = ({
	headSha,
	outcome,
	body,
	comments,
}: {
	headSha: string;
	outcome: ReviewOutcome;
	body: string;
	comments: readonly DraftReviewComment[];
}) => ({
	commit_id: headSha,
	event: GH_EVENTS[outcome],
	body,
	comments: comments.map(({ path, side, startLine, endLine, body: text }) => {
		const ghSide = side === "old" ? "LEFT" : "RIGHT";
		return {
			path,
			body: text,
			line: endLine,
			side: ghSide,
			...(startLine < endLine
				? { start_line: startLine, start_side: ghSide }
				: {}),
		};
	}),
});

export const parseGhSubmittedReview = (stdout: string): { url: string } => ({
	url: z.object({ html_url: z.string() }).parse(JSON.parse(stdout)).html_url,
});

const ghRestComment = z.object({
	id: z.number(),
	user: z.object({ login: z.string() }).nullable(),
	body: z.string(),
	path: z.string(),
	line: z.number().nullable().optional(),
	start_line: z.number().nullable().optional(),
	side: z.enum(["LEFT", "RIGHT"]).nullable().optional(),
	created_at: z.string(),
	html_url: z.string(),
});

// A reply as the REST API returns it, in the thread it was posted to.
export const parseGhReply = (
	stdout: string,
	threadId: string | undefined,
): ReviewComment => {
	const comment = ghRestComment.parse(JSON.parse(stdout));
	const end = comment.line ?? 1;
	return {
		id: String(comment.id),
		...(threadId === undefined ? {} : { threadId }),
		author: comment.user?.login ?? "unknown",
		body: comment.body,
		path: comment.path,
		side: comment.side === "LEFT" ? "old" : "new",
		startLine: comment.start_line ?? end,
		endLine: end,
		resolved: false,
		createdAt: timestamp(comment.created_at) ?? 0,
		url: comment.html_url,
	};
};
