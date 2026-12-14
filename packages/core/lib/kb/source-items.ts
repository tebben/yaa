import type { IssueDetail } from "@yaa/contracts/issue-tracker";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import type { SourceFilter, SourceItem } from "@yaa/contracts/kb";
import { type MessageThread, threadMarkdown } from "@yaa/contracts/messages";
import type {
	ChangeRequest,
	ChangeRequestTerms,
	ReviewComment,
} from "@yaa/contracts/source-control";

const when = (at: number) => new Date(at).toISOString().slice(0, 10);

const quoted = (body: string) =>
	body
		.trim()
		.split("\n")
		.map((line) => `> ${line}`)
		.join("\n");

const DAY_MS = 24 * 60 * 60_000;

type Detail = [string, string];
const details = (pairs: readonly (readonly [string, string | null])[]) =>
	pairs.flatMap(([label, value]): Detail[] =>
		value === null || value === "" ? [] : [[label, value]],
	);

// An issue is open or closed for a source's filter: closed when its
// tracker says it is done.
export const issueState = (issue: IssueDetail): "open" | "closed" =>
	issue.stateCategory === "done" || issue.state.toLowerCase() === "closed"
		? "closed"
		: "open";

// A change request is open, merged or closed for a source's filter; a draft
// is open.
export const requestState = (
	request: ChangeRequest,
): "open" | "merged" | "closed" =>
	request.state === "draft" ? "open" : request.state;

// Whether a source's filter keeps an item in this state, changed then.
export const keeps = (
	filter: SourceFilter,
	state: "open" | "merged" | "closed",
	changedAt: number,
	now: number,
) =>
	(filter.states.length === 0 || filter.states.includes(state)) &&
	(filter.sinceDays === null || changedAt >= now - filter.sinceDays * DAY_MS);

// When a sync with this filter starts reading: the cursor, or the start of
// the filter's window if that is later.
export const startOf = (
	filter: SourceFilter,
	cursor: number | null,
	now: number,
): number | null => {
	const window =
		filter.sinceDays === null ? null : now - filter.sinceDays * DAY_MS;
	if (window === null) return cursor;
	return cursor === null ? window : Math.max(cursor, window);
};

// An issue as the knowledge base keeps it: its title, its description,
// then each comment under who wrote it and when, if the filter reads them;
// its state, author, assignee and labels are details beside the text, and
// its labels its tags if the filter says so
// (docs/spec/16-knowledge-base.md, Sources).
export const issueItem = (
	issue: IssueDetail,
	filter: SourceFilter,
): SourceItem => {
	const comments = filter.comments
		? issue.comments.map(
				(comment) =>
					`### ${comment.author}, ${when(comment.createdAt)}\n\n${comment.body.trim()}`,
			)
		: [];
	const title = `${issueLabel(issue.key)} ${issue.title}`;
	return {
		key: issue.key,
		title,
		url: issue.url,
		author: issue.author ?? null,
		date: issue.createdAt,
		changedAt: issue.updatedAt,
		tags: filter.labelsAsTags ? issue.labels : [],
		details: details([
			["State", issue.state],
			["Opened by", issue.author ?? null],
			["Assigned to", issue.assignee],
			["Labels", issue.labels.join(", ")],
		]),
		content: {
			type: "markdown",
			text: [
				`# ${title}`,
				issue.description.trim(),
				comments.length === 0 ? "" : `## Comments\n\n${comments.join("\n\n")}`,
			]
				.filter((part) => part !== "")
				.join("\n\n"),
		},
	};
};

// A change request as the knowledge base keeps it: its title, its
// description, then its review comments by file and line, each thread
// together; its state, author and branches are details beside the text.
export const requestItem = (
	request: ChangeRequest,
	comments: readonly ReviewComment[],
	terms: ChangeRequestTerms,
): SourceItem => {
	const threads = new Map<string, ReviewComment[]>();
	for (const comment of comments) {
		const thread = comment.threadId ?? comment.id;
		threads.set(thread, [...(threads.get(thread) ?? []), comment]);
	}
	const discussion = [...threads.values()].map((thread) => {
		const [first] = thread;
		const where =
			first === undefined
				? ""
				: `${first.path}, line ${first.startLine === first.endLine ? first.startLine : `${first.startLine}-${first.endLine}`}`;
		const replies = thread.map(
			(comment) =>
				`${comment.author}, ${when(comment.createdAt)}:\n\n${quoted(comment.body)}`,
		);
		const resolved = thread.some((comment) => comment.resolved)
			? " (resolved)"
			: "";
		return `### ${where}${resolved}\n\n${replies.join("\n\n")}`;
	});
	const title = `${terms.short} ${request.number} ${request.title}`;
	return {
		key: String(request.number),
		title,
		url: request.url,
		author: request.author,
		date: request.createdAt,
		changedAt: request.updatedAt,
		tags: [],
		details: details([
			["State", request.state],
			["By", request.author],
			["From", request.sourceBranch],
			["Into", request.targetBranch],
		]),
		content: {
			type: "markdown",
			text: [
				`# ${title}`,
				request.description.trim(),
				discussion.length === 0
					? ""
					: `## Review comments\n\n${discussion.join("\n\n")}`,
			]
				.filter((part) => part !== "")
				.join("\n\n"),
		},
	};
};

// The requests changed at or after `since` (all when null), the least
// recently changed first, at most `limit`, and whether more are left.
export const changedRequests = (
	requests: readonly ChangeRequest[],
	since: number | null,
	limit: number,
): { requests: ChangeRequest[]; more: boolean } => {
	const changed = requests
		.filter(({ updatedAt }) => since === null || updatedAt >= since)
		.sort((a, b) => a.updatedAt - b.updatedAt);
	return { requests: changed.slice(0, limit), more: changed.length > limit };
};

// A chat thread or a mail as the knowledge base keeps it: its subject, or
// the start of its first message, then each message under who wrote it.
export const threadItem = (thread: MessageThread): SourceItem => {
	const [first] = thread.messages;
	const opening = first?.text.trim().split("\n")[0]?.slice(0, 80) ?? "";
	return {
		key: thread.id,
		title:
			thread.subject?.trim() ||
			opening ||
			`Message from ${first?.author ?? "someone"}`,
		url: thread.url ?? null,
		author: first?.author ?? null,
		date: first?.sentAt ?? null,
		changedAt: thread.changedAt,
		tags: [],
		details: [],
		content: { type: "markdown", text: threadMarkdown(thread) },
	};
};
