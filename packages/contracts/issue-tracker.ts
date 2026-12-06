import * as z from "zod";
import { defineProtocol } from "./lib/define.ts";
import { repoTarget } from "./source-control.ts";

// Issue-tracker contracts shared across the core/app tracker interface and
// GitHub/GitLab issue panels (docs/spec/04-connectors.md,
// docs/decisions/0084-connectors-and-issue-trackers.md).

export const issueComment = z.object({
	id: z.string(),
	author: z.string(),
	body: z.string(),
	createdAt: z.number(),
	url: z.string().optional(),
});

export const issueSummary = z.object({
	key: z.string().min(1),
	title: z.string(),
	// Markdown, whatever the tracker writes it in.
	description: z.string(),
	state: z.string(),
	stateCategory: z.enum(["todo", "in-progress", "done"]).optional(),
	assignee: z.string().nullable(),
	author: z.string().optional(),
	labels: z.array(z.string()).default([]),
	url: z.string(),
});

export const issueDetail = issueSummary.extend({
	comments: z.array(issueComment),
	createdAt: z.number(),
	updatedAt: z.number(),
});

// The issue a worktree was started from, as core keeps it with the worktree:
// the id of the tracker's connector, and what rows and chips show without
// asking the tracker.
export const issueRef = z.object({
	tracker: z.string().min(1),
	key: z.string().min(1),
	title: z.string(),
	url: z.string(),
});

// The connector that serves a project's issues, and the repository whose
// issues it reads.
export const issueTrackerMatch = z.object({
	connector: z.string(),
	repo: repoTarget,
});

// The key as its host writes it: "#12" for the number of a GitHub or GitLab
// issue, and a Jira-style key as it is.
export const issueLabel = (key: string): string =>
	/^\d+$/.test(key) ? `#${key}` : key;

// What a prompt carries of an issue: the text the agent reads.
export const issueText = ({
	key,
	title,
	description,
	url,
}: Pick<IssueSummary, "key" | "title" | "description" | "url">) =>
	`Issue ${key}: ${title}\n${url}${description.trim() === "" ? "" : `\n\n${description.trim()}`}`;

// Minimal generic issue-tracker interface used by core and worktree creation.
export const issueTrackerProtocol = defineProtocol({
	requests: {
		"issues.resolveId": {
			params: z.object({
				input: z.string(),
				prefix: z.string().default(""),
			}),
			result: z.object({ key: z.string() }),
		},
		"issues.get": {
			params: z.object({
				repo: repoTarget.optional(),
				key: z.string().min(1),
			}),
			result: z.object({ issue: issueDetail }),
		},
	},
	events: {},
});

// Full GitHub/GitLab issue operations used by their tracker panels.
export const gitIssuesProtocol = defineProtocol({
	requests: {
		...issueTrackerProtocol.requests,
		"issues.list": {
			params: z.object({
				repo: repoTarget,
				state: z.enum(["open", "closed", "all"]).default("open"),
				query: z.string().optional(),
				label: z.string().optional(),
				assignee: z.string().optional(),
				author: z.string().optional(),
			}),
			result: z.object({
				issues: z.array(issueSummary),
				counts: z.object({
					open: z.number().int().nonnegative(),
					closed: z.number().int().nonnegative(),
				}),
			}),
		},
		"issues.comment": {
			params: z.object({
				repo: repoTarget,
				key: z.string().min(1),
				body: z.string().min(1),
			}),
			result: z.object({ comment: issueComment }),
		},
		"issues.setState": {
			params: z.object({
				repo: repoTarget,
				key: z.string().min(1),
				state: z.enum(["open", "closed"]),
			}),
			result: z.object({ issue: issueDetail }),
		},
		"issues.assign": {
			params: z.object({
				repo: repoTarget,
				key: z.string().min(1),
				assignee: z.string().nullable(),
			}),
			result: z.object({ issue: issueDetail }),
		},
		"issues.edit": {
			params: z.object({
				repo: repoTarget,
				key: z.string().min(1),
				title: z.string().min(1),
				description: z.string(),
			}),
			result: z.object({ issue: issueDetail }),
		},
		// The labels the repository defines, which an issue can be given.
		"issues.labels": {
			params: z.object({ repo: repoTarget }),
			result: z.object({ labels: z.array(z.string()) }),
		},
		// Gives the issue exactly these labels.
		"issues.setLabels": {
			params: z.object({
				repo: repoTarget,
				key: z.string().min(1),
				labels: z.array(z.string().min(1)),
			}),
			result: z.object({ issue: issueDetail }),
		},
		// The usernames an issue of the repository can be assigned to.
		"issues.assignees": {
			params: z.object({ repo: repoTarget }),
			result: z.object({ users: z.array(z.string()) }),
		},
	},
	events: {},
});

export type IssueComment = z.infer<typeof issueComment>;
export type IssueSummary = z.infer<typeof issueSummary>;
export type IssueDetail = z.infer<typeof issueDetail>;
export type IssueRef = z.infer<typeof issueRef>;
export type IssueTrackerMatch = z.infer<typeof issueTrackerMatch>;
export type IssueTrackerProtocol = typeof issueTrackerProtocol;
export type GitIssuesProtocol = typeof gitIssuesProtocol;
