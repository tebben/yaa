import type { Annotation } from "@yaa/contracts/annotations";

// The annotated lines with the ones around them, numbered, the annotated ones
// marked, in a fence no line of them can close.
const excerpt = ({ startLine, snippet }: Annotation) => {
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

const place = ({ path, source, startLine, endLine, stale }: Annotation) => {
	const lines =
		startLine === endLine
			? `line ${startLine}`
			: `lines ${startLine}-${endLine}`;
	const side =
		source === "worktree"
			? "new"
			: `old, as in ${source === "head" ? "HEAD" : "the index"}`;
	const changed = stale
		? "\nThe code has changed since this comment; the snippet shows it as it was."
		: "";
	return `${path}, ${lines} (${side})${changed}`;
};

// Annotations as one message to an agent.
export const reviewMessage = (annotations: readonly Annotation[]): string =>
	[
		"Review comments on this worktree. Address each of them. A `>` marks the lines a comment is on.",
		...annotations.map(
			(one, index) =>
				`${index + 1}. ${place(one)}\n${excerpt(one)}\n${one.text}`,
		),
	].join("\n\n");
