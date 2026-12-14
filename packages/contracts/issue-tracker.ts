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

// The state `issues.move` names on a tracker whose issues are only open or
// closed, as GitHub's and GitLab's are; undefined for any other.
export const openOrClosed = (to: string): "open" | "closed" | undefined => {
	const state = to.trim().toLowerCase();
	return state === "open" || state === "closed" ? state : undefined;
};

// The number of the issue `gh issue create` or `glab issue create` made,
// from the link to it each prints last.
export const createdIssueNumber = (output: string): string | undefined =>
	[...output.matchAll(/\/issues\/(\d+)\b/g)].at(-1)?.[1];

// What a prompt carries of an issue: the text the agent reads.
export const issueText = ({
	key,
	title,
	description,
	url,
}: Pick<IssueSummary, "key" | "title" | "description" | "url">) =>
	`Issue ${key}: ${title}\n${url}${description.trim() === "" ? "" : `\n\n${description.trim()}`}`;

// Who can see the tracker's issues: a public repository's are anyone's, an
// internal GitLab project's the instance's users', and the rest, Jira
// included, the members'.
export const issueVisibility = z.enum(["public", "internal", "private"]);

// Someone an issue can be given to: the tracker's id for them and the name
// the form shows.
export const issuePerson = z.object({ id: z.string(), name: z.string() });

// A value of a tracker's own field, as `issues.create` takes it: an option's
// id, several of them, text or a number.
export const createFieldValue = z.union([
	z.string(),
	z.array(z.string()),
	z.number(),
]);

// A field the New issue form asks for besides the title, body, labels and
// assignee, such as Jira's project, type, priority, parent or sprint
// (docs/spec/04-connectors.md).
export const createField = z.object({
	// The tracker's own id, the key of its value in `issues.create`.
	id: z.string().min(1),
	name: z.string(),
	required: z.boolean(),
	// How the form asks for it; a field it cannot ask for is `unsupported`,
	// which blocks creating when required.
	kind: z.enum(["choice", "choices", "text", "number", "unsupported"]),
	options: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
	value: createFieldValue.optional(),
	// Changing it changes which fields the tracker asks for, so the form
	// reads them again: Jira's project and issue type.
	rereads: z.boolean().default(false),
	// Its value comes back on the project's next issue, "as last time": Jira's
	// project, issue type, parent and sprint.
	remembered: z.boolean().default(false),
	// A chip in the form's top row, such as the Jira project, or a row.
	placement: z.enum(["chip", "row"]).default("row"),
});

// The values of the tracker's own fields chosen so far, by field id.
export const createFieldValues = z.record(z.string(), createFieldValue);

// Minimal generic issue-tracker interface used by core and worktree creation.
export const issueTrackerProtocol = defineProtocol({
	requests: {
		// What the New issue form asks for and offers, for the fields chosen
		// so far.
		"issues.createFields": {
			params: z.object({
				repo: repoTarget.optional(),
				values: createFieldValues.default({}),
			}),
			result: z.object({
				visibility: issueVisibility,
				labels: z.array(z.string()),
				assignees: z.array(issuePerson),
				fields: z.array(createField),
			}),
		},
		// Creates an issue; the body is markdown.
		"issues.create": {
			params: z.object({
				repo: repoTarget.optional(),
				title: z.string().trim().min(1),
				body: z.string(),
				labels: z.array(z.string().min(1)).default([]),
				// An `issuePerson`'s id.
				assignee: z.string().nullable().default(null),
				fields: createFieldValues.default({}),
			}),
			result: z.object({ issue: issueSummary }),
		},
		// At most 10 open issues matching the text, newest first, within the
		// fields chosen so far (Jira's project).
		"issues.search": {
			params: z.object({
				repo: repoTarget.optional(),
				values: createFieldValues.default({}),
				query: z.string().trim().min(1),
			}),
			result: z.object({ issues: z.array(issueSummary) }),
		},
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
		// The issues that changed at or after `since` (all when null), with
		// their comments, the least recently changed first, at most `limit`:
		// what the knowledge base keeps of a project's issues
		// (docs/spec/16-knowledge-base.md, Sources). `project` holds the
		// project's answers to the tracker's `projectFields`, such as Jira's
		// project keys.
		"issues.changed": {
			params: z.object({
				repo: repoTarget.optional(),
				since: z.number().nullable(),
				limit: z.number().int().min(1).max(100).default(25),
				project: z.record(z.string(), z.string()).default({}),
			}),
			result: z.object({ issues: z.array(issueDetail) }),
		},
		// Comments on the issue; the body is markdown.
		"issues.comment": {
			params: z.object({
				repo: repoTarget.optional(),
				key: z.string().min(1),
				body: z.string().min(1),
			}),
			result: z.object({ comment: issueComment }),
		},
		// Moves the issue to the status named, case ignored: `open` or
		// `closed` on GitHub and GitLab; on Jira the status a transition leads
		// to, or the transition's name. An unknown one fails with the
		// statuses the issue can move to.
		"issues.move": {
			params: z.object({
				repo: repoTarget.optional(),
				key: z.string().min(1),
				to: z.string().trim().min(1),
			}),
			result: z.object({ issue: issueSummary }),
		},
		// What the project's answers to the tracker's `projectFields` come to,
		// for its page in the settings screen: the options of each field of
		// kind `choices`, and how many open issues the answers select; null
		// while they select none, or for a tracker that does not count.
		"issues.scope": {
			params: z.object({
				repo: repoTarget.optional(),
				project: z.record(z.string(), z.string()).default({}),
			}),
			result: z.object({
				choices: z.record(
					z.string(),
					z.array(z.object({ value: z.string(), label: z.string() })),
				),
				open: z.number().int().min(0).nullable(),
			}),
		},
		// At most 50 open issues assigned to the signed-in user, newest first,
		// within the project's answers to `projectFields`.
		"issues.assigned": {
			params: z.object({
				repo: repoTarget.optional(),
				project: z.record(z.string(), z.string()).default({}),
			}),
			result: z.object({ issues: z.array(issueSummary) }),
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
export type IssueVisibility = z.infer<typeof issueVisibility>;
export type IssuePerson = z.infer<typeof issuePerson>;
export type CreateField = z.infer<typeof createField>;
export type CreateFieldValue = z.infer<typeof createFieldValue>;
export type CreateFieldValues = z.infer<typeof createFieldValues>;
export type IssueTrackerProtocol = typeof issueTrackerProtocol;
export type GitIssuesProtocol = typeof gitIssuesProtocol;
export type IssueScope = z.infer<
	(typeof issueTrackerProtocol.requests)["issues.scope"]["result"]
>;
