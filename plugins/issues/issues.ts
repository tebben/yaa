import type { IssueSummary } from "@yaa/contracts/issue-tracker";
import type { Worktree } from "@yaa/contracts/projects";

// What narrows the issues the overview panel lists: words of text, and a
// label, assignee or author clicked in a row.
export type IssueFilter = {
	query: string;
	label?: string | undefined;
	assignee?: string | undefined;
	author?: string | undefined;
};

type Filtered = Pick<
	IssueSummary,
	"key" | "title" | "labels" | "assignee" | "author"
>;

// Whether every word typed is in the issue's key, title, labels, assignee or
// author, ignoring case, and the clicked label, assignee and author are its.
export const matchesIssue = (
	issue: Filtered,
	{ query, label, assignee, author }: IssueFilter,
): boolean => {
	if (label !== undefined && !issue.labels.includes(label)) return false;
	if (assignee !== undefined && issue.assignee !== assignee) return false;
	if (author !== undefined && issue.author !== author) return false;
	const haystack = [
		issue.key,
		`#${issue.key}`,
		issue.title,
		...issue.labels,
		issue.assignee ?? "",
		issue.author ?? "",
	]
		.join("\n")
		.toLowerCase();
	return query
		.toLowerCase()
		.split(/\s+/)
		.every((word) => haystack.includes(word));
};

// The worktree started from the issue, if there is one.
export const worktreeOfIssue = (
	worktrees: readonly Worktree[],
	tracker: string,
	key: string,
): Worktree | undefined =>
	worktrees.find(
		({ issue, index }) =>
			index > 0 && issue?.tracker === tracker && issue.key === key,
	);

// Whether the issue is settled: closed on GitHub and GitLab, or in the done
// category of a tracker that has workflows.
export const isClosed = ({
	state,
	stateCategory,
}: Pick<IssueSummary, "state" | "stateCategory">): boolean =>
	stateCategory === "done" || state === "closed";

const UNITS: readonly [name: string, seconds: number][] = [
	["d", 86_400],
	["h", 3_600],
	["m", 60],
];

// How long before `now` a time was, in its largest unit: "3h ago".
export const ago = (time: number, now: number): string => {
	const seconds = Math.max(0, Math.floor((now - time) / 1000));
	const unit = UNITS.find(([, size]) => seconds >= size);
	return unit === undefined
		? "just now"
		: `${Math.floor(seconds / unit[1])}${unit[0]} ago`;
};
