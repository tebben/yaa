import type { IssueSummary } from "@yaa/contracts/issue-tracker";

// What narrows the issues the overview panel lists: words of text, and a
// label or assignee clicked in a row.
export type IssueFilter = {
	query: string;
	label?: string | undefined;
	assignee?: string | undefined;
};

export type IssueFacet = "label" | "assignee";

type Filtered = Pick<
	IssueSummary,
	"key" | "title" | "labels" | "assignee" | "author"
>;

// Whether every word typed is in the issue's key, title, labels, assignee or
// author, ignoring case, and the clicked label and assignee are its.
export const matchesIssue = (
	issue: Filtered,
	{ query, label, assignee }: IssueFilter,
): boolean => {
	if (label !== undefined && !issue.labels.includes(label)) return false;
	if (assignee !== undefined && issue.assignee !== assignee) return false;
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

// Whether the issue is settled: closed on GitHub and GitLab, or in the done
// category of a tracker that has workflows.
export const isClosed = ({
	state,
	stateCategory,
}: Pick<IssueSummary, "state" | "stateCategory">): boolean =>
	stateCategory === "done" || state === "closed";
