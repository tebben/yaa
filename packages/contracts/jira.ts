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
	comments: z.array(issueComment),
	transitions: z.array(jiraTransition),
	createdAt: z.number(),
	updatedAt: z.number(),
});

// What a project's Jira panel reads: the issues its scope selects. The panel
// filters and groups them itself.
export const jiraScope = z.object({
	projectKeys: z.array(z.string()).default([]),
	parent: z.string().optional(),
	jql: z.string().optional(),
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
			params: jiraScope,
			result: z.object({ issues: z.array(jiraIssueSummary) }),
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
		// Changes the title, the priority or both; a field left out stays.
		"jira.edit": {
			params: z.object({
				key: z.string().min(1),
				title: z.string().min(1).optional(),
				priority: z.string().min(1).optional(),
			}),
			result: z.object({ issue: jiraIssueDetail }),
		},
		// The priorities the ticket's screen allows, in Jira's order.
		"jira.priorities": {
			params: z.object({ key: z.string().min(1) }),
			result: z.object({ priorities: z.array(z.string()) }),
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
export type JiraScope = z.infer<typeof jiraScope>;
export type JiraProtocol = typeof jiraProtocol;
