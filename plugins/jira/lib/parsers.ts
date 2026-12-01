import type { IssueComment } from "@yaa/contracts/issue-tracker";
import type {
	JiraIssueDetail,
	JiraIssueSummary,
	JiraStatusCount,
	JiraTransition,
	JiraUser,
} from "@yaa/contracts/jira";
import { ConnectorError } from "@yaa/plugin-api";
import * as z from "zod";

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
				"Set a ticket prefix in Settings > Worktrees or enter a full key like PROJ-123",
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

export const buildJql = (params: {
	projectKeys?: readonly string[] | undefined;
	parent?: string | undefined;
	jql?: string | undefined;
	query?: string | undefined;
	assignee?: string | undefined;
	issueType?: string | undefined;
	sprint?: string | undefined;
}): string => {
	const clauses: string[] = [];
	const customJql = params.jql?.trim() ?? "";
	if (customJql !== "") {
		// Split any trailing ORDER BY so extra filters stay syntactically valid.
		const orderMatch = /\s+order\s+by\s+[\s\S]+$/i.exec(customJql);
		const core =
			orderMatch === null
				? customJql
				: customJql.slice(0, orderMatch.index).trim();
		const trailingOrder = orderMatch?.[0] ?? "";
		if (core !== "") clauses.push(`(${core})`);
		addFilterClauses(clauses, params);
		return trailingOrder !== ""
			? `${clauses.join(" AND ")}${trailingOrder}`
			: `${clauses.join(" AND ")} ORDER BY updated DESC`;
	}

	const keys = (params.projectKeys ?? [])
		.map((k) => k.trim().toUpperCase())
		.filter(Boolean);
	if (keys.length === 1 && keys[0] !== undefined) {
		clauses.push(`project = ${quoteJql(keys[0])}`);
	} else if (keys.length > 1) {
		clauses.push(`project in (${keys.map(quoteJql).join(", ")})`);
	}
	const parent = params.parent?.trim();
	if (parent) clauses.push(`parent = ${quoteJql(parent.toUpperCase())}`);
	addFilterClauses(clauses, params);
	if (clauses.length === 0) return "ORDER BY updated DESC";
	return `${clauses.join(" AND ")} ORDER BY updated DESC`;
};

const addFilterClauses = (
	clauses: string[],
	params: {
		query?: string | undefined;
		assignee?: string | undefined;
		issueType?: string | undefined;
		sprint?: string | undefined;
	},
) => {
	const query = params.query?.trim();
	if (query) {
		if (/^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(query)) {
			clauses.push(
				`(key = ${quoteJql(query.toUpperCase())} OR summary ~ ${quoteJql(query)})`,
			);
		} else {
			clauses.push(`summary ~ ${quoteJql(query)}`);
		}
	}
	const assignee = params.assignee?.trim();
	if (assignee) {
		if (assignee.toLowerCase() === "unassigned") {
			clauses.push("assignee is EMPTY");
		} else if (assignee === "@me") {
			clauses.push("assignee = currentUser()");
		} else {
			clauses.push(`assignee = ${quoteJql(assignee)}`);
		}
	}
	const issueType = params.issueType?.trim();
	if (issueType) clauses.push(`issuetype = ${quoteJql(issueType)}`);
	const sprint = params.sprint?.trim();
	if (sprint) clauses.push(`sprint = ${quoteJql(sprint)}`);
};

const adfNode = z.object({
	type: z.string(),
	text: z.string().optional(),
	attrs: z.record(z.string(), z.unknown()).optional(),
	content: z.array(z.unknown()).optional(),
});

const extractNodeText = (node: unknown): string => {
	if (node === null || node === undefined) return "";
	if (typeof node === "string") return node;
	const parsed = adfNode.safeParse(node);
	if (!parsed.success) return "";
	const { type, text, attrs, content } = parsed.data;
	switch (type) {
		case "text":
			return text ?? "";
		case "hardBreak":
			return "\n";
		case "mention":
			return typeof attrs?.["text"] === "string" ? attrs["text"] : "@user";
		case "emoji":
			return typeof attrs?.["text"] === "string"
				? attrs["text"]
				: typeof attrs?.["shortName"] === "string"
					? attrs["shortName"]
					: "";
		case "inlineCard":
			return typeof attrs?.["url"] === "string" ? attrs["url"] : "";
		case "paragraph":
		case "heading":
		case "blockquote":
		case "codeBlock":
		case "listItem":
			return `${(content ?? []).map(extractNodeText).join("")}\n`;
		case "bulletList":
		case "orderedList":
			return (content ?? [])
				.map((item, idx) => {
					const prefix = type === "orderedList" ? `${idx + 1}. ` : "- ";
					const body = extractNodeText(item).trimEnd();
					return body ? `${prefix}${body}\n` : "";
				})
				.join("");
		default:
			return (content ?? []).map(extractNodeText).join("");
	}
};

export const adfToPlainText = (adf: unknown): string =>
	extractNodeText(adf)
		.replace(/\n{3,}/g, "\n\n")
		.trim();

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
	const plain = adfToPlainText(issue.fields.description);
	return {
		key: issue.key,
		title: issue.fields.summary,
		description: plain,
		descriptionFormat: "plain",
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
		body: adfToPlainText(c.body),
		bodyFormat: "plain",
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
		plainDescription: summary.description,
		adfDescription: issue.fields.description ?? null,
		comments: (issue.fields.comment?.comments ?? []).map(parseJiraComment),
		transitions,
		createdAt: timestamp(issue.fields.created),
		updatedAt: timestamp(issue.fields.updated),
	};
};

export const summarizeJiraStatuses = (
	issues: readonly JiraIssueSummary[],
): JiraStatusCount[] => {
	const counts = new Map<string, JiraStatusCount>();
	for (const issue of issues) {
		const existing = counts.get(issue.state);
		if (existing === undefined) {
			counts.set(issue.state, {
				name: issue.state,
				category: issue.stateCategory ?? "todo",
				count: 1,
			});
		} else {
			existing.count += 1;
		}
	}
	const rank = { todo: 0, "in-progress": 1, done: 2 } as const;
	return [...counts.values()].sort(
		(a, b) =>
			rank[a.category] - rank[b.category] || a.name.localeCompare(b.name),
	);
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
