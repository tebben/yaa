// What the review panel lists: which annotations show, in which groups and
// order, and what the agent is doing with each (docs/spec/14-review.md).
import {
	type Annotation,
	annotationPath,
	type FindingAxis,
} from "@yaa/contracts/annotations";
import type { ReadingOrderEntry, ReviewView } from "@yaa/contracts/review";
import { AXES } from "@yaa/contracts/review-report";

export type ListAuthor = Annotation["author"]["kind"];
// The list as findings by what is left to do, or as the changed files in
// the order to read them.
export type ListMode = "findings" | "files";

// Empty for every axis, or every author.
export type ListFilter = {
	axes: ReadonlySet<FindingAxis>;
	authors: ReadonlySet<ListAuthor>;
};

export const NO_FILTER: ListFilter = { axes: new Set(), authors: new Set() };

export const shows = (one: Annotation, { axes, authors }: ListFilter) =>
	(axes.size === 0 ||
		(one.finding !== undefined && axes.has(one.finding.axis))) &&
	(authors.size === 0 || authors.has(one.author.kind));

export const filtered = ({ axes, authors }: ListFilter) =>
	axes.size > 0 || authors.size > 0;

// Where a finding is with the review's agent, beyond its stored state:
// waiting for the chat's turn, in the turn that fixes or verifies it, or
// sent to fix with no turn left that would resolve it. Without a review an
// annotation sent to the active chat is just that, sent.
export type AgentStatus =
	| "queued"
	| "fixing"
	| "verifying"
	| "unconfirmed"
	| "sent";

export const agentStatus = (
	one: Annotation,
	review: Pick<ReviewView, "queued" | "active"> | null,
): AgentStatus | undefined => {
	if (review === null) return one.state === "sent" ? "sent" : undefined;
	const running = review.active?.ids.includes(one.id)
		? review.active.action
		: undefined;
	if (running === "fix") return "fixing";
	if (running === "verify") return "verifying";
	if (review.queued.includes(one.id)) return "queued";
	return one.state === "sent" ? "unconfirmed" : undefined;
};

// Sent to the host as part of a published review. A reviewer's thread has
// a link to the host too, and is not this.
export const isPublished = (one: Annotation) =>
	one.published !== undefined && one.author.kind !== "reviewer";

export type GroupKey =
	| "open"
	| "reviewers"
	| "resolved"
	| "dismissed"
	| "published";
export const GROUP_KEYS: readonly GroupKey[] = [
	"open",
	"reviewers",
	"resolved",
	"dismissed",
	"published",
];
export type StateGroup = { key: GroupKey; title: string; items: Annotation[] };

// Findings first, Must before Could, then by axis as the method reports
// them, then as written.
const rank = ({ finding }: Annotation) =>
	finding === undefined
		? 2 * AXES.length
		: (finding.weight === "must" ? 0 : AXES.length) +
			AXES.indexOf(finding.axis);
const byImportance = (a: Annotation, b: Annotation) =>
	rank(a) - rank(b) || a.at - b.at;

// By what is left to do: open, with the reviewers' threads apart since a
// reply there goes to the host, then resolved and dismissed, then what was
// published to the host, which is the host's from then on. Reviewers and
// Published show only while they have any; the others always, so their
// counts do.
export const stateGroups = (all: readonly Annotation[]): StateGroup[] => {
	const published = all.filter(isPublished);
	const annotations = all.filter((one) => !isPublished(one));
	const open = annotations.filter(
		(one) => one.state === "open" || one.state === "sent",
	);
	const of = (key: GroupKey, title: string, items: Annotation[]) => ({
		key,
		title,
		items: items.toSorted(byImportance),
	});
	const reviewers = open.filter((one) => one.author.kind === "reviewer");
	return [
		of(
			"open",
			"Open",
			open.filter((one) => one.author.kind !== "reviewer"),
		),
		...(reviewers.length === 0
			? []
			: [of("reviewers", "Reviewers", reviewers)]),
		of(
			"resolved",
			"Resolved",
			annotations.filter((one) => one.state === "resolved"),
		),
		of(
			"dismissed",
			"Dismissed",
			annotations.filter((one) => one.state === "dismissed"),
		),
		...(published.length === 0
			? []
			: [of("published", "Published", published)]),
	];
};

// A changed file as the list heads it: where it comes in the reading order,
// and what the agent said of it when it set one.
export type FileGroup = {
	key: string;
	// Undefined for what is on the whole change.
	path: string | undefined;
	entry: ReadingOrderEntry | undefined;
	items: Annotation[];
};

// The changed files in the order to read them: the whole change's findings,
// the agent's reading order, riskiest first, then the files it left out in
// the diff's order, then annotated files the branch did not change. Each
// with its annotations by line, done ones included.
export const fileGroups = (
	annotations: readonly Annotation[],
	readingOrder: readonly ReadingOrderEntry[],
	changed: readonly string[],
): FileGroup[] => {
	const line = ({ anchor }: Annotation) =>
		anchor.scope === "lines" ? anchor.startLine : 0;
	const on = (path: string | undefined) =>
		annotations
			.filter((one) => annotationPath(one) === path)
			.toSorted((a, b) => line(a) - line(b));
	const entries = new Map(readingOrder.map((entry) => [entry.path, entry]));
	const paths = [
		...new Set([
			...entries.keys(),
			...changed,
			...annotations.flatMap((one) => annotationPath(one) ?? []),
		]),
	];
	const whole = on(undefined);
	return [
		...(whole.length === 0
			? []
			: [{ key: "change", path: undefined, entry: undefined, items: whole }]),
		...paths.map((path) => ({
			key: path,
			path,
			entry: entries.get(path),
			items: on(path),
		})),
	];
};

// What the foot says the review needs next, when no button says it
// (docs/spec/14-review.md, The review panel).
export const nextStep = (
	annotations: readonly Annotation[],
	review: Pick<ReviewView, "queued" | "active" | "agent" | "summary">,
): { text: string; working: boolean; unconfirmed: string[] } => {
	const count = (total: number, one: string, many = `${one}s`) =>
		`${total} ${total === 1 ? one : many}`;
	const unconfirmed = annotations
		.filter((one) => agentStatus(one, review) === "unconfirmed")
		.map((one) => one.id);
	const { active, agent } = review;
	if (active !== null) {
		const about = active.ids.length;
		const doing = {
			start: "is reviewing",
			rereview: "is reviewing again",
			fix: `is fixing ${count(about, "finding")}`,
			verify: `is verifying ${count(about, "fix", "fixes")}`,
			ask: "is answering",
			draftReplies: "is drafting replies",
		}[active.action];
		return { text: `${agent} ${doing}`, working: true, unconfirmed };
	}
	if (unconfirmed.length > 0) {
		return {
			text: `${count(unconfirmed.length, "fix was", "fixes were")} not confirmed`,
			working: false,
			unconfirmed,
		};
	}
	const open = annotations.filter(
		(one) =>
			one.state === "open" &&
			one.published === undefined &&
			one.author.kind !== "reviewer",
	).length;
	const text =
		open > 0
			? `${count(open, "finding")} to go through`
			: review.summary === undefined
				? "No findings yet"
				: annotations.length === 0
					? "No findings"
					: "All findings handled";
	return { text, working: false, unconfirmed };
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
