import { type Annotation, authorName } from "@yaa/contracts/annotations";

// The annotated lines with the ones around them, numbered, the annotated ones
// marked, in a fence no line of them can close.
const excerpt = ({ anchor }: Annotation) => {
	if (anchor.scope !== "lines") return undefined;
	const { startLine, snippet } = anchor;
	const { before, lines, after } = snippet;
	const first = startLine - before.length;
	const width = String(
		first + before.length + lines.length + after.length,
	).length;
	const numbered = [...before, ...lines, ...after].map((line, index) => {
		const commented =
			index >= before.length && index < before.length + lines.length;
		return `${commented ? ">" : " "} ${String(first + index).padStart(width)} | ${line}`;
	});
	const ticks = numbered
		.flatMap((line) => line.match(/`+/g) ?? [])
		.reduce((most, run) => Math.max(most, run.length), 2);
	const fence = "`".repeat(ticks + 1);
	return [fence, ...numbered, fence].join("\n");
};

const sideOf = (
	source: Extract<Annotation["anchor"], { scope: "lines" }>["source"],
) => {
	if (source === "worktree") return "new";
	if (source === "head") return "old, as in HEAD";
	if (source === "index") return "old, as in the index";
	return `old, as in the base ${source.commit.slice(0, 7)}`;
};

// Where an annotation is, in words.
export const annotationPlace = ({ anchor, stale }: Annotation): string => {
	if (anchor.scope === "change") return "the whole change";
	if (anchor.scope === "file") return `${anchor.path}, the whole file`;
	const { path, startLine, endLine, source } = anchor;
	const lines =
		startLine === endLine
			? `line ${startLine}`
			: `lines ${startLine}-${endLine}`;
	const changed = stale
		? "\nThe code has changed since this comment; the snippet shows it as it was."
		: "";
	return `${path}, ${lines} (${sideOf(source)})${changed}`;
};

// One annotation with its place, lines, text and thread, for an agent.
export const describeAnnotation = (one: Annotation): string => {
	const head = one.title === undefined ? "" : `${one.title}\n`;
	const thread = one.replies.map(
		(reply) => `Reply by ${authorName(reply.author)}: ${reply.text}`,
	);
	return [annotationPlace(one), excerpt(one), `${head}${one.text}`, ...thread]
		.filter((part) => part !== undefined)
		.join("\n");
};

// Annotations as one message to an agent.
export const reviewMessage = (annotations: readonly Annotation[]): string =>
	[
		"Review comments on this worktree. Address each of them. A `>` marks the lines a comment is on.",
		...annotations.map(
			(one, index) => `${index + 1}. ${describeAnnotation(one)}`,
		),
	].join("\n\n");
