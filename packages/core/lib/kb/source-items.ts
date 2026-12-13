import type { IssueDetail } from "@yaa/contracts/issue-tracker";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import type { SourceItem } from "@yaa/contracts/kb";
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

// An issue as the knowledge base keeps it: its title, state and labels,
// its description, then each comment under who wrote it and when
// (docs/spec/16-knowledge-base.md, Sources).
export const issueItem = (issue: IssueDetail): SourceItem => {
	const facts = [
		`State: ${issue.state}`,
		issue.author === undefined ? null : `Opened by ${issue.author}`,
		issue.assignee === null ? null : `Assigned to ${issue.assignee}`,
		issue.labels.length === 0 ? null : `Labels: ${issue.labels.join(", ")}`,
	].filter((line) => line !== null);
	const comments = issue.comments.map(
		(comment) =>
			`### ${comment.author}, ${when(comment.createdAt)}\n\n${comment.body.trim()}`,
	);
	const title = `${issueLabel(issue.key)} ${issue.title}`;
	return {
		key: issue.key,
		title,
		url: issue.url,
		author: issue.author ?? null,
		date: issue.createdAt,
		changedAt: issue.updatedAt,
		tags: issue.labels,
		content: {
			type: "markdown",
			text: [
				`# ${title}`,
				facts.join("\n\n"),
				issue.description.trim(),
				comments.length === 0 ? "" : `## Comments\n\n${comments.join("\n\n")}`,
			]
				.filter((part) => part !== "")
				.join("\n\n"),
		},
	};
};

// A change request as the knowledge base keeps it: its title, branches and
// state, its description, then its review comments by file and line, each
// thread together.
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
		content: {
			type: "markdown",
			text: [
				`# ${title}`,
				`State: ${request.state}\n\nBy ${request.author}, from ${request.sourceBranch} into ${request.targetBranch}`,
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
		content: { type: "markdown", text: threadMarkdown(thread) },
	};
};
