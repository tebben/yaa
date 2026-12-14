import type { IssueComment } from "@yaa/contracts/issue-tracker";
import type {
	JiraIssueDetail,
	JiraIssueSummary,
	JiraTransition,
	JiraUser,
} from "@yaa/contracts/jira";
import { ConnectorError } from "@yaa/plugin-api";
import * as z from "zod";
import { adfToMarkdown } from "./adf.ts";

export const normalizeSiteUrl = (raw: string): string => {
	const trimmed = raw.trim();
	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		throw new Error(
			"Enter a valid Jira Cloud URL, such as https://your-org.atlassian.net",
		);
	}
	if (parsed.protocol !== "https:") {
		throw new Error("Jira Cloud site URL must use https://");
	}
	return parsed.origin;
};

export const resolveJiraKey = (input: string, prefix: string): string => {
	const trimmed = input.trim();
	if (trimmed === "") {
		throw new ConnectorError("not-found", "Enter a Jira ticket key or number");
	}
	if (/^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(trimmed)) {
		return trimmed.toUpperCase();
	}
	if (/^\d+$/.test(trimmed)) {
		const cleanPrefix = prefix.trim().toUpperCase();
		if (cleanPrefix === "") {
			throw new ConnectorError(
				"not-found",
				"Enter a full Jira key like PROJ-123",
			);
		}
		const joined = cleanPrefix.endsWith("-") ? cleanPrefix : `${cleanPrefix}-`;
		return `${joined}${trimmed}`;
	}
	throw new ConnectorError(
		"not-found",
		`Expected a Jira key like PROJ-123, got "${input}"`,
	);
};

const quoteJql = (value: string): string =>
	`"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

// The query a project's Jira scope makes: its own JQL as written, or its
// project keys and parent together, the latest changed first. Jira refuses a
// query with no condition, so a scope with none gives nothing to run.
export const buildJql = ({
	projectKeys = [],
	parent,
	jql,
}: {
	projectKeys?: readonly string[] | undefined;
	parent?: string | undefined;
	jql?: string | undefined;
}): string | undefined => {
	const custom = jql?.trim() ?? "";
	if (custom !== "") return custom;
	const clauses: string[] = [];
	const keys = projectKeys
		.map((key) => key.trim().toUpperCase())
		.filter(Boolean);
	if (keys.length > 0) {
		clauses.push(`project in (${keys.map(quoteJql).join(", ")})`);
	}
	const epic = parent?.trim();
	if (epic) clauses.push(`parent = ${quoteJql(epic.toUpperCase())}`);
	return clauses.length === 0
		? undefined
		: `${clauses.join(" AND ")} ORDER BY updated DESC`;
};

// The query for the scope's tickets changed in the last `minutes` (all
// when null), the least recently changed first. Jira reads a relative time
// in no time zone.
export const changedJql = (
	scope: Parameters<typeof buildJql>[0],
	minutes: number | null,
): string | undefined => {
	const jql = buildJql(scope);
	if (jql === undefined) return undefined;
	const condition = jql.replace(/\s+ORDER\s+BY\s[\s\S]*$/i, "");
	const since = minutes === null ? "" : ` AND updated >= "-${minutes}m"`;
	return `(${condition})${since} ORDER BY updated ASC`;
};

// The scope's open tickets, without an order, for counting them.
export const openJql = (
	scope: Parameters<typeof buildJql>[0],
): string | undefined => {
	const jql = buildJql(scope);
	if (jql === undefined) return undefined;
	const condition = jql.replace(/\s+ORDER\s+BY\s[\s\S]*$/i, "");
	return `(${condition}) AND statusCategory != Done`;
};

// The scope's open tickets assigned to the signed-in user, newest first.
export const assignedJql = (
	scope: Parameters<typeof buildJql>[0],
): string | undefined => {
	const jql = buildJql(scope);
	if (jql === undefined) return undefined;
	const condition = jql.replace(/\s+ORDER\s+BY\s[\s\S]*$/i, "");
	return `(${condition}) AND assignee = currentUser() AND statusCategory != Done ORDER BY created DESC`;
};

// The transition `issues.move` takes to the status named, by the status it
// leads to or its own name, case ignored.
export const transitionTo = <T extends { name: string; toStatus: string }>(
	transitions: readonly T[],
	to: string,
): T | undefined => {
	const wanted = to.trim().toLowerCase();
	return (
		transitions.find(({ toStatus }) => toStatus.toLowerCase() === wanted) ??
		transitions.find(({ name }) => name.toLowerCase() === wanted)
	);
};

export const plainTextToAdf = (text: string) => {
	const paragraphs = text
		.split(/\n{2,}/)
		.map((block) => block.trim())
		.filter(Boolean);
	return {
		type: "doc",
		version: 1,
		content:
			paragraphs.length === 0
				? [{ type: "paragraph", content: [] }]
				: paragraphs.map((block) => ({
						type: "paragraph",
						content: block
							.split("\n")
							.flatMap((line, index) => [
								...(index > 0 ? [{ type: "hardBreak" }] : []),
								{ type: "text", text: line },
							]),
					})),
	};
};

export const mapStatusCategory = (
	key: string | undefined,
): "todo" | "in-progress" | "done" => {
	switch (key?.toLowerCase()) {
		case "done":
			return "done";
		case "indeterminate":
			return "in-progress";
		default:
			return "todo";
	}
};

const timestamp = (iso: string | null | undefined): number => {
	if (!iso) return 0;
	const ms = Date.parse(iso);
	return Number.isNaN(ms) ? 0 : ms;
};

const jiraUserJson = z.object({
	accountId: z.string(),
	displayName: z.string(),
	emailAddress: z.string().optional(),
});

const jiraStatusJson = z.object({
	name: z.string(),
	statusCategory: z.object({ key: z.string().optional() }).optional(),
});

const jiraSprintItem = z.object({
	name: z.string(),
	state: z.string().optional(),
});

const jiraSprintField = z.array(jiraSprintItem);

const extractSprint = (fields: Record<string, unknown>): string | null => {
	const direct = jiraSprintField.safeParse(fields["sprint"]);
	const candidates = direct.success
		? direct.data
		: Object.values(fields).flatMap((val) => {
				const parsed = jiraSprintField.safeParse(val);
				return parsed.success ? parsed.data : [];
			});
	if (candidates.length === 0) return null;
	const active = candidates.find((s) => s.state === "active");
	return (active ?? candidates.at(-1))?.name ?? null;
};

const jiraCommentJson = z.object({
	id: z.string(),
	author: z.object({ displayName: z.string() }).nullable().optional(),
	body: z.unknown(),
	created: z.string(),
});

const jiraTransitionJson = z.object({
	id: z.string(),
	name: z.string(),
	to: jiraStatusJson,
});

const jiraIssueFieldsJson = z
	.object({
		summary: z.string(),
		description: z.unknown().nullable().optional(),
		status: jiraStatusJson,
		assignee: jiraUserJson.nullable().optional(),
		reporter: jiraUserJson.nullable().optional(),
		issuetype: z.object({ name: z.string() }).optional(),
		priority: z.object({ name: z.string() }).nullable().optional(),
		labels: z.array(z.string()).default([]),
		comment: z.object({ comments: z.array(jiraCommentJson) }).optional(),
		created: z.string().optional(),
		updated: z.string().optional(),
	})
	.passthrough();

const jiraIssueJson = z.object({
	key: z.string(),
	fields: jiraIssueFieldsJson,
	transitions: z.array(jiraTransitionJson).optional(),
});

export const parseJiraIssueSummary = (
	raw: unknown,
	siteUrl: string,
): JiraIssueSummary => {
	const issue = jiraIssueJson.parse(raw);
	return {
		key: issue.key,
		title: issue.fields.summary,
		description: adfToMarkdown(issue.fields.description),
		state: issue.fields.status.name,
		stateCategory: mapStatusCategory(issue.fields.status.statusCategory?.key),
		assignee: issue.fields.assignee?.displayName ?? null,
		assigneeAccountId: issue.fields.assignee?.accountId ?? null,
		...(issue.fields.reporter?.displayName === undefined
			? {}
			: {
					author: issue.fields.reporter.displayName,
					reporter: issue.fields.reporter.displayName,
				}),
		labels: issue.fields.labels,
		url: `${siteUrl}/browse/${issue.key}`,
		issueType: issue.fields.issuetype?.name ?? "Issue",
		sprint: extractSprint(issue.fields),
		priority: issue.fields.priority?.name ?? null,
	};
};

export const parseJiraComment = (raw: unknown): IssueComment => {
	const c = jiraCommentJson.parse(raw);
	return {
		id: c.id,
		author: c.author?.displayName ?? "unknown",
		body: adfToMarkdown(c.body),
		createdAt: timestamp(c.created),
	};
};

export const parseJiraIssueDetail = (
	raw: unknown,
	siteUrl: string,
	transitionsOverride?: readonly JiraTransition[],
): JiraIssueDetail => {
	const issue = jiraIssueJson.parse(raw);
	const summary = parseJiraIssueSummary(issue, siteUrl);
	const transitions: JiraTransition[] =
		transitionsOverride !== undefined
			? [...transitionsOverride]
			: (issue.transitions ?? []).map((t) => ({
					id: t.id,
					name: t.name,
					toStatus: t.to.name,
					toCategory: mapStatusCategory(t.to.statusCategory?.key),
				}));
	return {
		...summary,
		comments: (issue.fields.comment?.comments ?? []).map(parseJiraComment),
		transitions,
		createdAt: timestamp(issue.fields.created),
		updatedAt: timestamp(issue.fields.updated),
	};
};

export const parseJiraUsers = (raw: unknown): JiraUser[] =>
	z
		.array(jiraUserJson)
		.parse(raw)
		.map((u) => ({
			accountId: u.accountId,
			displayName: u.displayName,
			...(u.emailAddress === undefined ? {} : { email: u.emailAddress }),
		}));

// `/issue/{key}/editmeta`: the priorities the ticket's edit screen allows,
// none when the screen has no priority field.
export const parseJiraPriorities = (raw: unknown): string[] =>
	z
		.object({
			fields: z.object({
				priority: z
					.object({ allowedValues: z.array(z.object({ name: z.string() })) })
					.optional(),
			}),
		})
		.parse(raw)
		.fields.priority?.allowedValues.map(({ name }) => name) ?? [];

export const parseJiraError = (
	status: number,
	bodyText: string,
	retryAfterHeader?: string | null,
): ConnectorError => {
	let message = `Jira responded with HTTP ${status}`;
	try {
		const parsed = z
			.object({
				errorMessages: z.array(z.string()).optional(),
				errors: z.record(z.string(), z.string()).optional(),
				message: z.string().optional(),
			})
			.safeParse(JSON.parse(bodyText));
		if (parsed.success) {
			const parts = [
				...(parsed.data.errorMessages ?? []),
				...Object.values(parsed.data.errors ?? {}),
				...(parsed.data.message ? [parsed.data.message] : []),
			].filter(Boolean);
			if (parts.length > 0) message = parts.join("; ");
		}
	} catch {
		if (bodyText.trim() !== "") message = bodyText.trim();
	}
	if (status === 429) {
		const seconds = Number(retryAfterHeader ?? "");
		const retryAfterMs =
			Number.isFinite(seconds) && seconds > 0
				? Math.round(seconds * 1000)
				: 60_000;
		return new ConnectorError("rate-limit", message, retryAfterMs);
	}
	if (status === 401 || status === 403) {
		return new ConnectorError("auth", message);
	}
	if (status === 404) {
		return new ConnectorError("not-found", message);
	}
	return new ConnectorError("error", message);
};
