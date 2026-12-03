// The review as a report: what the review panel lists, as markdown, which the
// editor shows and publishing proposes (docs/spec/14-review.md).
import {
	type Annotation,
	authorName,
	type FindingAxis,
	isOpen,
} from "./annotations.ts";
import type { Review, ReviewReference, ReviewVerdict } from "./review.ts";

export const AXES: readonly FindingAxis[] = [
	"spec",
	"standards",
	"correctness",
];

export const axisTitle: Record<FindingAxis, string> = {
	spec: "Spec",
	standards: "Standards",
	correctness: "Correctness",
};

export const verdictTitle: Record<ReviewVerdict, string> = {
	looksGood: "Looks good",
	needsChanges: "Needs changes",
	needsDiscussion: "Needs discussion",
};

export const referenceTitle = (reference: ReviewReference): string => {
	switch (reference.kind) {
		case "request":
			return `#${reference.number} ${reference.title}`;
		case "issue":
			return `${reference.key} ${reference.title}`;
		case "file":
			return reference.path;
		case "text":
			return reference.text.split("\n")[0] ?? "";
	}
};

// Where an annotation is, as a list shows it.
export const placeLabel = ({ anchor }: Annotation): string => {
	if (anchor.scope === "change") return "whole change";
	if (anchor.scope === "file") return anchor.path;
	const lines =
		anchor.startLine === anchor.endLine
			? `${anchor.startLine}`
			: `${anchor.startLine}–${anchor.endLine}`;
	const side = anchor.source === "worktree" ? "" : " (old)";
	return `${anchor.path}:${lines}${side}`;
};

const stateLabel = (one: Annotation): string | undefined => {
	switch (one.state) {
		case "open":
			return undefined;
		case "sent":
			return "sent to fix";
		case "resolved":
			return one.finding?.evidence?.passed === true
				? "resolved · verified"
				: "resolved";
		case "dismissed":
			return one.reason === undefined
				? "dismissed"
				: `dismissed: ${one.reason}`;
	}
};

// Must before Could, then in the order written.
export const byWeight = (a: Annotation, b: Annotation): number =>
	(a.finding?.weight === "must" ? 0 : 1) -
		(b.finding?.weight === "must" ? 0 : 1) || a.at - b.at;

const quote = (text: string) =>
	text
		.trim()
		.split("\n")
		.map((line) => `> ${line}`)
		.join("\n");

const entry = (one: Annotation): string => {
	const weight =
		one.finding === undefined
			? ""
			: one.finding.weight === "must"
				? "**Must** "
				: "Could ";
	const state = stateLabel(one);
	const agreed =
		one.finding?.agreedBy && one.finding.agreedBy.length > 0
			? `agreed by ${one.finding.agreedBy.join(", ")}`
			: undefined;
	const num = one.number === undefined ? "" : `#${one.number} `;
	const head = `### ${num}${weight}${one.title ?? one.text.split("\n")[0]}`;
	const meta = [`\`${placeLabel(one)}\``, agreed, state]
		.filter(Boolean)
		.join(" · ");
	const body = one.title === undefined ? "" : one.text;
	const suggestion =
		one.finding?.suggestion === undefined
			? ""
			: `Suggested change:\n\n\`\`\`\n${one.finding.suggestion}\n\`\`\``;
	const evidence =
		one.finding?.evidence === undefined
			? ""
			: (() => {
					const { command, output, passed } = one.finding.evidence;
					const label =
						passed === true
							? "Verified"
							: passed === false
								? "Reproduced"
								: "Evidence";
					const heading =
						command === undefined ? `${label}:` : `${label} (\`${command}\`):`;
					return `${heading}\n\n\`\`\`\n${output}\n\`\`\``;
				})();
	const thread = one.replies.map(
		(reply) => `**${authorName(reply.author)}:**\n${quote(reply.text)}`,
	);
	return [head, meta, body, suggestion, evidence, ...thread]
		.filter((part) => part !== "")
		.join("\n\n");
};

// The review as markdown: its reference, base and verdict, the summary, the
// findings by axis, Must first, and the questions with their answers.
export const reviewReport = (
	review: Review,
	annotations: readonly Annotation[],
): string => {
	const findings = annotations.filter((one) => one.finding !== undefined);
	const others = annotations.filter(
		(one) => one.finding === undefined && one.author.kind !== "reviewer",
	);
	const reviewers = annotations.filter(
		(one) => one.finding === undefined && one.author.kind === "reviewer",
	);
	const reference =
		review.references.length === 0
			? review.summary?.found === undefined
				? "No spec: reviewed on Standards and Correctness"
				: `Spec: ${review.summary.found}, found by the agent`
			: `Checked against: ${review.references.map(referenceTitle).join(", ")}`;
	const head = [
		`# Review of ${review.request === null ? "this branch" : `${review.request.term} #${review.request.number}: ${review.request.title}`}`,
		[
			reference,
			`Base: ${review.base.target} at \`${review.base.commit.slice(0, 7)}\``,
			review.summary === undefined
				? "Not reviewed yet"
				: `Verdict: ${verdictTitle[review.summary.verdict]}`,
			`${findings.filter(isOpen).length} open of ${findings.length} findings`,
			...(review.secondOpinion?.summary === undefined
				? []
				: [
						`Second opinion (${review.secondOpinion.agent}): ${verdictTitle[review.secondOpinion.summary.verdict]}`,
					]),
		].join("  \n"),
		review.summary?.text ?? "",
		...(review.secondOpinion?.summary === undefined
			? []
			: [
					`**Second opinion (${review.secondOpinion.agent}):** ${review.secondOpinion.summary.text}`,
				]),
	];
	const riskTitle = { high: "High", medium: "Medium", low: "Low" } as const;
	const readingOrder =
		review.readingOrder === undefined || review.readingOrder.length === 0
			? []
			: [
					"## Reading order",
					review.readingOrder
						.map(
							(file, index) =>
								`${index + 1}. **${riskTitle[file.risk]}** \`${file.path}\` — ${file.summary}`,
						)
						.join("\n"),
				];
	const axes = AXES.flatMap((axis) => {
		const of = findings
			.filter((one) => one.finding?.axis === axis)
			.toSorted(byWeight);
		return of.length === 0 ? [] : [`## ${axisTitle[axis]}`, ...of.map(entry)];
	});
	const section = (title: string, list: readonly Annotation[]) =>
		list.length === 0 ? [] : [`## ${title}`, ...list.map(entry)];
	return [
		...head,
		...readingOrder,
		...axes,
		...section("Questions and notes", others),
		...section("Reviewers", reviewers),
	]
		.filter((part) => part !== "")
		.join("\n\n")
		.concat("\n");
};

// What publishing proposes as the review's body: the summary and the picked
// findings that cannot go inline.
export const publishBody = (
	review: Review,
	summaryOnly: readonly Annotation[],
): string => {
	const verdict =
		review.summary === undefined ? "" : review.summary.text.trim();
	const rest = summaryOnly.map((one) => {
		const place =
			one.anchor.scope === "change" ? "" : ` (\`${placeLabel(one)}\`)`;
		return `- **${one.title ?? one.text.split("\n")[0]}**${place}${one.title === undefined ? "" : `\n  ${one.text.trim().replaceAll("\n", "\n  ")}`}`;
	});
	return [verdict, ...(rest.length === 0 ? [] : [rest.join("\n")])]
		.filter((part) => part !== "")
		.join("\n\n");
};
