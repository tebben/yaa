import * as z from "zod";
import { defineProtocol } from "./lib/define.ts";

// Shared source-control service contract implemented by GitHub (`gh`), GitLab
// (`glab`) and the dev fake connector (docs/spec/04-connectors.md,
// docs/spec/06-git-review-pr.md).

export const repoTarget = z.object({
	host: z.string().min(1),
	owner: z.string().min(1),
	name: z.string().min(1),
	fullPath: z.string().min(1),
	remoteUrl: z.string(),
});

// Host-specific vocabulary shown in the UI (`pull request` / `PR` on GitHub,
// `merge request` / `MR` on GitLab).
export const changeRequestTerms = z.strictObject({
	singular: z.string().min(1),
	plural: z.string().min(1),
	short: z.string().min(1),
});

export const sourceControlMatch = z.object({
	connector: z.string(),
	repo: repoTarget,
	terms: changeRequestTerms,
});

export const changeRequestState = z.enum(["draft", "open", "merged", "closed"]);

export const reviewState = z.enum([
	"none",
	"pending",
	"approved",
	"changes-requested",
	"commented",
]);

export const mergeability = z.enum([
	"mergeable",
	"conflicting",
	"blocked",
	"checking",
	"unknown",
]);

export const mergeMethod = z.enum(["merge", "squash", "rebase"]);

export const checkStatus = z.enum([
	"queued",
	"running",
	"passed",
	"failed",
	"cancelled",
	"skipped",
]);

export const checkJob = z.object({
	id: z.string(),
	name: z.string(),
	workflow: z.string().optional(),
	status: checkStatus,
	durationSeconds: z.number().nonnegative().optional(),
	startedAt: z.number().optional(),
	completedAt: z.number().optional(),
	url: z.string().optional(),
	hasLog: z.boolean().default(false),
});

export const changeRequest = z.object({
	number: z.number().int().positive(),
	title: z.string(),
	description: z.string(),
	state: changeRequestState,
	url: z.string(),
	author: z.string(),
	sourceBranch: z.string(),
	targetBranch: z.string(),
	sourceRepo: z.string().optional(),
	// Where the host keeps the request's head in the repository, such as
	// `pull/12/head`: fetching it works for a fork's request too.
	fetchRef: z.string(),
	headSha: z.string(),
	reviewState,
	mergeability,
	canMerge: z.boolean(),
	checks: z.array(checkJob),
	createdAt: z.number(),
	updatedAt: z.number(),
});

export const reviewComment = z.object({
	id: z.string(),
	threadId: z.string().optional(),
	author: z.string(),
	body: z.string(),
	path: z.string(),
	side: z.enum(["old", "new"]),
	startLine: z.number().int().positive(),
	endLine: z.number().int().positive(),
	resolved: z.boolean(),
	createdAt: z.number(),
	url: z.string().optional(),
});

// How a posted review ends: a comment, or approving or asking for changes,
// which hosts refuse on one's own request.
export const reviewOutcome = z.enum(["comment", "approve", "requestChanges"]);

// A comment of a posted review, on lines of the request's diff at its head.
export const draftReviewComment = z.object({
	path: z.string().min(1),
	side: z.enum(["old", "new"]),
	startLine: z.number().int().positive(),
	endLine: z.number().int().positive(),
	body: z.string().min(1),
});

// The polling cache's resource that holds a repository's requests, open and
// settled, as `sc.listRequests` with state `all` returns them. The app, core
// and the pull requests plugin share it, so one poll serves them all.
export const REQUESTS_RESOURCE = "requests";

// The polling cache's resource that holds a branch's latest request, as
// `sc.getRequest` by branch returns it; the pull requests plugin watches it
// fast, and core keeps `REQUESTS_RESOURCE` in step with it.
const REQUEST_PREFIX = "request/";
export const requestResource = (branch: string) => `${REQUEST_PREFIX}${branch}`;
export const isRequestResource = (resource: string) =>
	resource.startsWith(REQUEST_PREFIX);

export const sourceControlProtocol = defineProtocol({
	requests: {
		"sc.listRequests": {
			params: z.object({
				repo: repoTarget,
				state: z.enum(["open", "all"]).default("open"),
				branch: z.string().optional(),
			}),
			result: z.object({ requests: z.array(changeRequest) }),
		},
		"sc.getRequest": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive().optional(),
				branch: z.string().optional(),
			}),
			result: z.object({ request: changeRequest.nullable() }),
		},
		"sc.createRequest": {
			params: z.object({
				repo: repoTarget,
				title: z.string().min(1),
				description: z.string(),
				sourceBranch: z.string().min(1),
				targetBranch: z.string().min(1),
				draft: z.boolean().default(false),
			}),
			result: z.object({ request: changeRequest }),
		},
		"sc.markReady": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive(),
			}),
			result: z.object({ request: changeRequest }),
		},
		"sc.mergeRequest": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive(),
				method: mergeMethod,
				headSha: z.string().optional(),
			}),
			result: z.object({ merged: z.literal(true) }),
		},
		"sc.getJobLog": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive(),
				jobId: z.string().min(1),
			}),
			result: z.object({ log: z.string() }),
		},
		// The address of a file's lines at a commit on the host's site, a
		// permalink; asks the host nothing.
		"sc.fileUrl": {
			params: z.object({
				repo: repoTarget,
				commit: z.string().min(1),
				path: z.string().min(1),
				startLine: z.number().int().positive(),
				endLine: z.number().int().positive(),
			}),
			result: z.object({ url: z.string() }),
		},
		"sc.getReviewComments": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive(),
			}),
			result: z.object({ comments: z.array(reviewComment) }),
		},
		// Posts one review, its comments together with its body and outcome,
		// on the request at `headSha`. `outcome` is what the host recorded,
		// which can be less than what was asked.
		"sc.submitReview": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive(),
				headSha: z.string().min(1),
				outcome: reviewOutcome,
				body: z.string(),
				comments: z.array(draftReviewComment),
			}),
			result: z.object({ url: z.string(), outcome: reviewOutcome }),
		},
		// Replies in the thread of a review comment.
		"sc.replyToThread": {
			params: z.object({
				repo: repoTarget,
				number: z.number().int().positive(),
				commentId: z.string().min(1),
				threadId: z.string().optional(),
				body: z.string().min(1),
			}),
			result: z.object({ comment: reviewComment }),
		},
	},
	events: {},
});

export type RepoTarget = z.infer<typeof repoTarget>;
export type ChangeRequestTerms = z.infer<typeof changeRequestTerms>;
export type SourceControlMatch = z.infer<typeof sourceControlMatch>;
export type ChangeRequestState = z.infer<typeof changeRequestState>;
export type ReviewState = z.infer<typeof reviewState>;
export type Mergeability = z.infer<typeof mergeability>;
export type MergeMethod = z.infer<typeof mergeMethod>;
export type CheckStatus = z.infer<typeof checkStatus>;
export type CheckJob = z.infer<typeof checkJob>;
export type ChangeRequest = z.infer<typeof changeRequest>;
export type ReviewComment = z.infer<typeof reviewComment>;
export type ReviewOutcome = z.infer<typeof reviewOutcome>;
export type DraftReviewComment = z.infer<typeof draftReviewComment>;
export type SourceControlProtocol = typeof sourceControlProtocol;
