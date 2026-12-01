import * as z from "zod";
import {
	issueComment,
	issueSummary,
	issueTrackerProtocol,
} from "./issue-tracker.ts";
import { defineProtocol } from "./lib/define.ts";
import { repoTarget } from "./source-control.ts";

// Jira Cloud connector contract (docs/spec/04-connectors.md,
// docs/decisions/0084-connectors-and-issue-trackers.md).

export const jiraTransition = z.object({
	id: z.string(),
	name: z.string(),
	toStatus: z.string(),
	toCategory: z.enum(["todo", "in-progress", "done"]),
});

export const jiraUser = z.object({
	accountId: z.string(),
	displayName: z.string(),
	email: z.string().optional(),
});

export const jiraIssueSummary = issueSummary.extend({
	issueType: z.string(),
	sprint: z.string().nullable(),
	priority: z.string().nullable(),
	reporter: z.string().optional(),
	assigneeAccountId: z.string().nullable(),
});

export const jiraIssueDetail = jiraIssueSummary.extend({
	plainDescription: z.string(),
	adfDescription: z.unknown(),
	comments: z.array(issueComment),
	transitions: z.array(jiraTransition),
	createdAt: z.number(),
	updatedAt: z.number(),
});

export const jiraStatusCount = z.object({
	name: z.string(),
	category: z.enum(["todo", "in-progress", "done"]),
	count: z.number().int().nonnegative(),
});

export const jiraProtocol = defineProtocol({
	requests: {
		...issueTrackerProtocol.requests,
		"issues.get": {
			params: z.object({
				repo: repoTarget.optional(),
				key: z.string().min(1),
			}),
			result: z.object({ issue: jiraIssueDetail }),
		},
		"jira.listIssues": {
			params: z.object({
				projectKeys: z.array(z.string()).default([]),
				parent: z.string().optional(),
				jql: z.string().optional(),
				query: z.string().optional(),
				assignee: z.string().optional(),
				issueType: z.string().optional(),
				sprint: z.string().optional(),
			}),
			result: z.object({
				issues: z.array(jiraIssueSummary),
				statuses: z.array(jiraStatusCount),
			}),
		},
		"jira.comment": {
			params: z.object({
				key: z.string().min(1),
				body: z.string().min(1),
			}),
			result: z.object({ comment: issueComment }),
		},
		"jira.transition": {
			params: z.object({
				key: z.string().min(1),
				transitionId: z.string().min(1),
			}),
			result: z.object({ issue: jiraIssueDetail }),
		},
		"jira.assign": {
			params: z.object({
				key: z.string().min(1),
				accountId: z.string().nullable(),
			}),
			result: z.object({ issue: jiraIssueDetail }),
		},
		"jira.searchUsers": {
			params: z.object({
				query: z.string(),
				projectKey: z.string().optional(),
			}),
			result: z.object({ users: z.array(jiraUser) }),
		},
		"jira.listProjects": {
			params: z.object({}),
			result: z.object({
				projects: z.array(z.object({ key: z.string(), name: z.string() })),
			}),
		},
	},
	events: {},
});

export type JiraTransition = z.infer<typeof jiraTransition>;
export type JiraUser = z.infer<typeof jiraUser>;
export type JiraIssueSummary = z.infer<typeof jiraIssueSummary>;
export type JiraIssueDetail = z.infer<typeof jiraIssueDetail>;
export type JiraStatusCount = z.infer<typeof jiraStatusCount>;
export type JiraProtocol = typeof jiraProtocol;
