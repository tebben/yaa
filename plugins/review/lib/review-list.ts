// What the review panel lists: which annotations show, in which groups and
// order, and what its filter says (docs/spec/14-review.md).
import {
	type Annotation,
	annotationPath,
	type FindingAxis,
} from "@yaa/contracts/annotations";
import { AXES, axisTitle, byWeight } from "@yaa/contracts/review-report";

export type ListState = "open" | "dismissed" | "resolved" | "published";
export type ListAuthor = "you" | "agent" | "reviewer";
export type Grouping = "axis" | "file";

export type ListFilter = {
	states: ReadonlySet<ListState>;
	// Empty for every axis, or every author.
	axes: ReadonlySet<FindingAxis>;
	authors: ReadonlySet<ListAuthor>;
};

export const DEFAULT_FILTER: ListFilter = {
	states: new Set(["open"]),
	axes: new Set(),
	authors: new Set(),
};

export const listState = (one: Annotation): ListState => {
	if (one.published !== undefined && one.author.kind !== "reviewer") {
		return "published";
	}
	switch (one.state) {
		case "open":
		case "sent":
			return "open";
		case "dismissed":
			return "dismissed";
		case "resolved":
			return "resolved";
	}
};

export const shows = (one: Annotation, filter: ListFilter): boolean =>
	filter.states.has(listState(one)) &&
	(filter.axes.size === 0 ||
		(one.finding !== undefined && filter.axes.has(one.finding.axis))) &&
	(filter.authors.size === 0 || filter.authors.has(one.author.kind));

const STATE_TITLES: Record<ListState, string> = {
	open: "Open",
	dismissed: "Dismissed",
	resolved: "Resolved",
	published: "Published",
};
const AUTHOR_TITLES: Record<ListAuthor, string> = {
	you: "you",
	agent: "the agent",
	reviewer: "reviewers",
};

// What the filter button says shows, such as "Open · everyone".
export const filterLabel = ({ states, axes, authors }: ListFilter): string => {
	const which = [...states].map((state) => STATE_TITLES[state]).join(", ");
	const axesText = [...axes].map((axis) => axisTitle[axis]).join(", ");
	const who =
		authors.size === 0
			? "everyone"
			: [...authors].map((author) => AUTHOR_TITLES[author]).join(", ");
	return [which || "Nothing", axesText, who].filter(Boolean).join(" · ");
};

export type Group = { key: string; title: string; items: Annotation[] };

const NOTES = "Questions and notes";
const REVIEWERS = "Reviewers";

// By axis, as the method reports, Must first; or by file in the diff's
// order, by line. What is no finding goes last, the reviewers' apart.
export const groupAnnotations = (
	annotations: readonly Annotation[],
	by: Grouping,
	fileOrder: readonly string[],
): Group[] => {
	if (by === "axis") {
		const groups: Group[] = AXES.map((axis) => ({
			key: axis,
			title: axisTitle[axis],
			items: annotations
				.filter((one) => one.finding?.axis === axis)
				.toSorted(byWeight),
		}));
		groups.push(
			{
				key: "notes",
				title: NOTES,
				items: annotations.filter(
					(one) => one.finding === undefined && one.author.kind !== "reviewer",
				),
			},
			{
				key: "reviewers",
				title: REVIEWERS,
				items: annotations.filter(
					(one) => one.finding === undefined && one.author.kind === "reviewer",
				),
			},
		);
		return groups.filter((group) => group.items.length > 0);
	}
	const order = (path: string | undefined) => {
		if (path === undefined) return -1;
		const at = fileOrder.indexOf(path);
		return at === -1 ? fileOrder.length : at;
	};
	const line = ({ anchor }: Annotation) =>
		anchor.scope === "lines" ? anchor.startLine : 0;
	const paths = [
		...new Set(annotations.map((one) => annotationPath(one) ?? "")),
	].sort(
		(a, b) =>
			order(a === "" ? undefined : a) - order(b === "" ? undefined : b) ||
			a.localeCompare(b),
	);
	return paths.map((path) => ({
		key: path === "" ? "change" : path,
		title: path === "" ? "Whole change" : path,
		items: annotations
			.filter((one) => (annotationPath(one) ?? "") === path)
			.toSorted((a, b) => line(a) - line(b)),
	}));
};

// The next unread one after `from` in the list's order, wrapping;
// `step` -1 goes back.
export const nextUnread = (
	ordered: readonly Annotation[],
	from: string | undefined,
	step: 1 | -1,
): Annotation | undefined => {
	const at = ordered.findIndex((one) => one.id === from);
	for (let index = 1; index <= ordered.length; index += 1) {
		const one = ordered.at((at + step * index) % ordered.length);
		if (one?.unread) return one;
	}
	return undefined;
};

// The lines that replace an annotation's lines with its suggested change;
// undefined when it has none, or its lines are not there as they were.
export const applySuggestion = (
	text: string,
	one: Annotation,
): string | undefined => {
	const suggestion = one.finding?.suggestion;
	const { anchor } = one;
	if (
		suggestion === undefined ||
		anchor.scope !== "lines" ||
		anchor.source !== "worktree" ||
		one.stale
	) {
		return undefined;
	}
	const newline = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	const current = lines.slice(anchor.startLine - 1, anchor.endLine);
	if (current.join("\n") !== anchor.snippet.lines.join("\n")) return undefined;
	return lines
		.toSpliced(
			anchor.startLine - 1,
			anchor.endLine - anchor.startLine + 1,
			...suggestion.split(/\r?\n/),
		)
		.join(newline);
};
