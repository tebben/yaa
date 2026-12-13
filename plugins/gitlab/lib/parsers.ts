import {
	type IssueComment,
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
	preferred: "gitlab.com",
	how: "Sign in with `glab auth login` in a terminal.",
};

export const parseGlabVersion = (stdout: string): string | undefined => {
	const match = /^glab\s+(?:version\s+)?v?([^\s(]+)/im.exec(stdout.trim());
	return match?.[1];
};

const glabHostJson = z.object({
	host: z.string(),
	state: z.string(),
	error: z.string().optional(),
	token_source: z.string().optional(),
	user: z.string().optional(),
	username: z.string().optional(),
});

const glabAuthJson = z.object({
	hosts: z.array(glabHostJson),
});

export const parseGlabAuthStatus = (
	stdout: string,
	stderr: string,
): ConnectorAuthStatus => {
	try {
		const raw = JSON.parse(stdout);
		const parsed = glabAuthJson.safeParse(raw);
		if (parsed.success) {
			const configured = parsed.data.hosts.filter(
				(entry) => entry.token_source !== "none",
			);
			const hosts: ConnectorHost[] = configured.map((entry) => {
				const account = entry.user ?? entry.username;
				if (entry.state === "success") {
					return {
						host: entry.host,
						state: "connected",
						...(account === undefined ? {} : { account }),
					};
				}
				return {
					host: entry.host,
					state: "error",
					...(account === undefined ? {} : { account }),
					problem: entry.error ?? entry.state,
				};
			});
			return hostsAuthStatus(hosts, SIGN_IN);
		}
	} catch {
		// Fall back to text parsing if JSON output is unavailable.
	}
	const combined = `${stdout}\n${stderr}`;
	const hosts: ConnectorHost[] = [];
	const linePattern = /Logged in to ([^\s]+) as ([^\s(]+)/gi;
	for (const match of combined.matchAll(linePattern)) {
		if (match[1] && match[2]) {
			hosts.push({ host: match[1], account: match[2], state: "connected" });
		}
	}
	return hostsAuthStatus(hosts, SIGN_IN);
};

export const classifyGlabError = (
	stderr: string,
	stdout: string,
): ConnectorError => {
	const detail = (stderr || stdout).trim() || "glab command failed";
	if (/429|too many requests|rate limit/i.test(detail)) {
		return new ConnectorError("rate-limit", detail, 60_000);
	}
	if (
		/401|unauthorized|no token|glab auth login|not logged in|invalid token/i.test(
			detail,
		)
	) {
		return new ConnectorError("auth", detail);
	}
	if (/404|not found|no merge request/i.test(detail)) {
		return new ConnectorError("not-found", detail);
	}
	return new ConnectorError("error", detail);
};

export const glabRepoArg = (repo: RepoTarget): string =>
	repo.host === "gitlab.com"
		? repo.fullPath
		: `https://${repo.host}/${repo.fullPath}`;

// A permalink to a file's lines at a commit: `#L4` for one, `#L4-9` for more.
export const glabFileUrl = ({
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
	`https://${repo.host}/${repo.fullPath}/-/blob/${commit}/${encodeURI(path)}#L${startLine}${endLine > startLine ? `-${endLine}` : ""}`;

const timestamp = (iso: string | null | undefined): number | undefined => {
	if (!iso) return undefined;
	const ms = Date.parse(iso);
	return Number.isNaN(ms) ? undefined : ms;
};

const glabJobJson = z.object({
	id: z.union([z.number(), z.string()]),
	name: z.string(),
	stage: z.string().optional(),
	status: z.string(),
	duration: z.number().nullable().optional(),
	started_at: z.string().nullable().optional(),
	finished_at: z.string().nullable().optional(),
	web_url: z.string().nullable().optional(),
});

const glabPipelineJson = z.object({
	jobs: z.array(glabJobJson).optional(),
});

const mapJobStatus = (raw: string): CheckStatus => {
	switch (raw.toLowerCase()) {
		case "success":
			return "passed";
		case "failed":
			return "failed";
		case "canceled":
		case "cancelled":
			return "cancelled";
		case "skipped":
		case "manual":
			return "skipped";
		case "running":
			return "running";
		default:
			return "queued";
	}
};

export const parseGlabPipelineJobs = (raw: unknown): CheckJob[] => {
	const parsed = glabPipelineJson.parse(raw);
	return (parsed.jobs ?? []).map((job) => {
		const status = mapJobStatus(job.status);
		const startedAt = timestamp(job.started_at);
		const completedAt = timestamp(job.finished_at);
		return {
			id: String(job.id),
			name: job.name,
			...(job.stage ? { workflow: job.stage } : {}),
			status,
			...(job.duration !== null && job.duration !== undefined
				? { durationSeconds: Math.max(0, Math.round(job.duration)) }
				: {}),
			...(startedAt === undefined ? {} : { startedAt }),
			...(completedAt === undefined ? {} : { completedAt }),
			...(job.web_url ? { url: job.web_url } : {}),
			hasLog: status === "failed",
		};
	});
};

const glabMrJson = z.object({
	iid: z.number().int().positive(),
	title: z.string(),
	description: z.string().nullable().optional(),
	state: z.string(),
	draft: z.boolean().optional(),
	work_in_progress: z.boolean().optional(),
	web_url: z.string(),
	author: z.object({ username: z.string() }).nullable().optional(),
	source_branch: z.string(),
	target_branch: z.string(),
	sha: z.string().nullable().optional(),
	diff_refs: z
		.object({ head_sha: z.string().nullable().optional() })
		.nullable()
		.optional(),
	has_conflicts: z.boolean().optional(),
	detailed_merge_status: z.string().optional(),
	merge_status: z.string().optional(),
	head_pipeline: glabPipelineJson.nullable().optional(),
	created_at: z.string(),
	updated_at: z.string(),
});

const glabApprovalsJson = z.object({
	approved: z.boolean().optional(),
	approvals_left: z.number().optional(),
	approved_by: z.array(z.unknown()).optional(),
});

const mapMrState = (rawState: string, isDraft: boolean): ChangeRequestState => {
	switch (rawState.toLowerCase()) {
		case "merged":
			return "merged";
		case "closed":
			return "closed";
		default:
			return isDraft ? "draft" : "open";
	}
};

const mapMrMergeability = (
	mr: z.infer<typeof glabMrJson>,
	state: ChangeRequestState,
): { mergeability: Mergeability; canMerge: boolean } => {
	if (state === "merged" || state === "closed") {
		return { mergeability: "unknown", canMerge: false };
	}
	const detailed = mr.detailed_merge_status?.toLowerCase();
	if (detailed === "conflict" || mr.has_conflicts === true) {
		return { mergeability: "conflicting", canMerge: false };
	}
	if (detailed === "checking" || detailed === "unchecked") {
		return { mergeability: "checking", canMerge: false };
	}
	if (detailed === "mergeable") {
		return { mergeability: "mergeable", canMerge: state === "open" };
	}
	if (
		detailed === "draft_status" ||
		detailed === "ci_must_pass" ||
		detailed === "ci_still_running" ||
		detailed === "not_approved" ||
		detailed === "discussions_not_resolved" ||
		detailed === "need_rebase" ||
		state === "draft"
	) {
		return { mergeability: "blocked", canMerge: false };
	}
	if (mr.merge_status === "can_be_merged") {
		return { mergeability: "mergeable", canMerge: state === "open" };
	}
	return { mergeability: "unknown", canMerge: false };
};

export const parseGlabMergeRequest = (
	raw: unknown,
	options?: {
		jobs?: readonly CheckJob[];
		approvals?: unknown;
	},
): ChangeRequest => {
	const mr = glabMrJson.parse(raw);
	const isDraft = mr.draft === true || mr.work_in_progress === true;
	const state = mapMrState(mr.state, isDraft);
	const { mergeability, canMerge } = mapMrMergeability(mr, state);
	let reviewState: ReviewState = "none";
	if (options?.approvals !== undefined) {
		const parsed = glabApprovalsJson.safeParse(options.approvals);
		if (parsed.success) {
			if (parsed.data.approved || (parsed.data.approved_by?.length ?? 0) > 0) {
				reviewState = "approved";
			} else if ((parsed.data.approvals_left ?? 0) > 0) {
				reviewState = "pending";
			}
		}
	}
	const checks =
		options?.jobs !== undefined
			? [...options.jobs]
			: mr.head_pipeline
				? parseGlabPipelineJobs(mr.head_pipeline)
				: [];
	return {
		number: mr.iid,
		title: mr.title,
		description: mr.description ?? "",
		state,
		url: mr.web_url,
		author: mr.author?.username ?? "unknown",
		sourceBranch: mr.source_branch,
		targetBranch: mr.target_branch,
		fetchRef: `merge-requests/${mr.iid}/head`,
		headSha: mr.diff_refs?.head_sha ?? mr.sha ?? "",
		reviewState,
		mergeability,
		canMerge,
		checks,
		createdAt: timestamp(mr.created_at) ?? 0,
		updatedAt: timestamp(mr.updated_at) ?? 0,
	};
};

export const parseGlabMergeRequestList = (stdout: string): ChangeRequest[] =>
	z
		.array(glabMrJson)
		.parse(JSON.parse(stdout))
		.map((mr) => parseGlabMergeRequest(mr));

const glabNotePosition = z.object({
	new_path: z.string().nullable().optional(),
	old_path: z.string().nullable().optional(),
	new_line: z.number().int().nullable().optional(),
	old_line: z.number().int().nullable().optional(),
	line_range: z
		.object({
			start: z
				.object({
					new_line: z.number().int().nullable().optional(),
					old_line: z.number().int().nullable().optional(),
				})
				.optional(),
			end: z
				.object({
					new_line: z.number().int().nullable().optional(),
					old_line: z.number().int().nullable().optional(),
				})
				.optional(),
		})
		.nullable()
		.optional(),
});

const glabDiscussionNote = z.object({
	id: z.union([z.number(), z.string()]),
	system: z.boolean().optional(),
	author: z.object({ username: z.string() }).nullable().optional(),
	body: z.string(),
	created_at: z.string(),
	resolved: z.boolean().optional(),
	position: glabNotePosition.nullable().optional(),
});

const glabDiscussion = z.object({
	id: z.string(),
	notes: z.array(glabDiscussionNote),
});

export const parseGlabDiscussions = (stdout: string): ReviewComment[] => {
	const discussions = z.array(glabDiscussion).parse(JSON.parse(stdout));
	return discussions.flatMap((discussion) =>
		discussion.notes.flatMap((note): ReviewComment[] => {
			if (note.system === true || !note.position) return [];
			const pos = note.position;
			const isOld = pos.new_line == null && pos.old_line != null;
			const path =
				(isOld ? pos.old_path : pos.new_path) ?? pos.new_path ?? pos.old_path;
			if (!path) return [];
			const end = (isOld ? pos.old_line : pos.new_line) ?? 1;
			const start =
				(isOld
					? pos.line_range?.start?.old_line
					: pos.line_range?.start?.new_line) ?? end;
			return [
				{
					id: String(note.id),
					threadId: discussion.id,
					author: note.author?.username ?? "unknown",
					body: note.body,
					path,
					side: isOld ? "old" : "new",
					startLine: Math.max(1, Math.min(start, end)),
					endLine: Math.max(1, Math.max(start, end)),
					resolved: note.resolved === true,
					createdAt: timestamp(note.created_at) ?? 0,
				},
			];
		}),
	);
};

const glabIssueNoteJson = z.object({
	id: z.union([z.number(), z.string()]),
	system: z.boolean().optional(),
	author: z.object({ username: z.string() }).nullable().optional(),
	body: z.string(),
	created_at: z.string(),
});

const glabIssueJson = z.object({
	iid: z.number().int().positive(),
	title: z.string(),
	description: z.string().nullable().optional(),
	state: z.string(),
	assignees: z.array(z.object({ username: z.string() })).optional(),
	assignee: z.object({ username: z.string() }).nullable().optional(),
	author: z.object({ username: z.string() }).nullable().optional(),
	labels: z.array(z.string()).default([]),
	web_url: z.string(),
	created_at: z.string().optional(),
	updated_at: z.string().optional(),
});

export const parseGlabIssueSummary = (raw: unknown): IssueSummary => {
	const issue = glabIssueJson.parse(raw);
	const closed = issue.state.toLowerCase() === "closed";
	return {
		key: String(issue.iid),
		title: issue.title,
		description: issue.description ?? "",
		state: closed ? "closed" : "open",
		stateCategory: closed ? "done" : "todo",
		assignee:
			issue.assignees?.[0]?.username ?? issue.assignee?.username ?? null,
		author: issue.author?.username ?? "unknown",
		labels: issue.labels,
		url: issue.web_url,
	};
};

export const parseGlabIssueNotes = (stdout: string): IssueComment[] =>
	z
		.array(glabIssueNoteJson)
		.parse(JSON.parse(stdout))
		.filter((note) => note.system !== true)
		.map((note) => ({
			id: String(note.id),
			author: note.author?.username ?? "unknown",
			body: note.body,
			createdAt: timestamp(note.created_at) ?? 0,
		}));

export const parseGlabIssueDetail = (
	raw: unknown,
	notesStdout = "[]",
): IssueDetail => {
	const issue = glabIssueJson.parse(raw);
	const summary = parseGlabIssueSummary(issue);
	return {
		...summary,
		comments: parseGlabIssueNotes(notesStdout),
		createdAt: timestamp(issue.created_at) ?? 0,
		updatedAt: timestamp(issue.updated_at) ?? 0,
	};
};

export const parseGlabIssueList = (stdout: string): IssueSummary[] =>
	z.array(glabIssueJson).parse(JSON.parse(stdout)).map(parseGlabIssueSummary);

// The issues a REST list returns, each read with `parseGlabIssueDetail`
// once its notes are.
export const parseGlabIssueItems = (stdout: string): unknown[] =>
	z.array(z.unknown()).parse(JSON.parse(stdout));

// The REST query for issues changed at or after a time, the least recently
// changed first.
export const glabChangedQuery = (since: number | null, limit: number) =>
	`/issues?scope=all&order_by=updated_at&sort=asc&per_page=${limit}${
		since === null
			? ""
			: `&updated_after=${encodeURIComponent(new Date(since).toISOString())}`
	}`;

const glabStatsJson = z.object({
	statistics: z.object({
		counts: z.object({
			opened: z.number().int().nonnegative(),
			closed: z.number().int().nonnegative(),
		}),
	}),
});

export const parseGlabIssueCounts = (
	stdout: string,
): { open: number; closed: number } => {
	const { counts } = glabStatsJson.parse(JSON.parse(stdout)).statistics;
	return { open: counts.opened, closed: counts.closed };
};

// `projects/:id/labels`: the project's label names.
export const parseGlabLabels = (stdout: string): string[] =>
	z
		.array(z.object({ name: z.string() }))
		.parse(JSON.parse(stdout))
		.map(({ name }) => name);

// `projects/:id`: whether the project is public, internal or private.
export const parseGlabVisibility = (stdout: string): IssueVisibility =>
	z.object({ visibility: issueVisibility }).parse(JSON.parse(stdout))
		.visibility;

// `projects/:id/users`: the usernames of the project's members.
export const parseGlabUsernames = (stdout: string): string[] =>
	z
		.array(z.object({ username: z.string() }))
		.parse(JSON.parse(stdout))
		.map(({ username }) => username);

export const resolveGlabIssueId = (input: string): string => {
	const cleaned = input.trim().replace(/^#/, "");
	if (!/^\d+$/.test(cleaned)) {
		throw new ConnectorError(
			"not-found",
			`Expected a GitLab issue IID, got "${input}"`,
		);
	}
	return cleaned;
};

const glabDiffRefs = z.object({
	diff_refs: z.object({
		base_sha: z.string(),
		start_sha: z.string(),
		head_sha: z.string(),
	}),
	web_url: z.string(),
});

// What a merge request's comments are placed against: its diff's commits,
// and its page.
export const parseGlabDiffRefs = (stdout: string) => {
	const { diff_refs, web_url } = glabDiffRefs.parse(JSON.parse(stdout));
	return { ...diff_refs, url: web_url };
};

// A draft note on a line of the diff. GitLab places a comment on one line,
// the last of its range.
export const glabDraftNote = (
	{ path, side, endLine, body }: DraftReviewComment,
	refs: { base_sha: string; start_sha: string; head_sha: string },
) => ({
	note: body,
	position: {
		position_type: "text",
		base_sha: refs.base_sha,
		start_sha: refs.start_sha,
		head_sha: refs.head_sha,
		old_path: path,
		new_path: path,
		...(side === "old" ? { old_line: endLine } : { new_line: endLine }),
	},
});

// Publishing the drafts: the summary, and the reviewer state that asks for
// changes. Approving is a call of its own.
export const glabBulkPublish = (outcome: ReviewOutcome, body: string) => ({
	...(body.trim() === "" ? {} : { note: body }),
	...(outcome === "requestChanges"
		? { reviewer_state: "requested_changes" }
		: {}),
});

const glabReviewers = z.array(
	z.object({ user: z.object({ username: z.string() }), state: z.string() }),
);

// GitLab records a request for changes as a plain review on tiers without
// it or for someone who may not approve, and says so only in the reviewer
// list.
export const recordedOutcome = (
	stdout: string,
	username: string,
): ReviewOutcome =>
	glabReviewers
		.parse(JSON.parse(stdout))
		.some(
			(one) =>
				one.user.username === username && one.state === "requested_changes",
		)
		? "requestChanges"
		: "comment";

const glabNote = z.object({
	id: z.union([z.number(), z.string()]),
	author: z.object({ username: z.string() }).nullable().optional(),
	body: z.string(),
	created_at: z.string(),
});

// A reply as GitLab returns it, in the discussion it was posted to.
export const parseGlabReply = (
	stdout: string,
	threadId: string,
	place: Pick<ReviewComment, "path" | "side" | "startLine" | "endLine">,
): ReviewComment => {
	const note = glabNote.parse(JSON.parse(stdout));
	return {
		id: String(note.id),
		threadId,
		author: note.author?.username ?? "unknown",
		body: note.body,
		...place,
		resolved: false,
		createdAt: timestamp(note.created_at) ?? 0,
	};
};
