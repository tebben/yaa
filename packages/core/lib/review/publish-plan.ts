import type { Annotation } from "@yaa/contracts/annotations";
import type { PublishPlan } from "@yaa/contracts/review";
import type { DraftReviewComment } from "@yaa/contracts/source-control";

type Range = { start: number; end: number };
// The lines of each file a diff shows, on each side, context included.
export type DiffLines = Map<string, { old: Range[]; new: Range[] }>;

// The lines each file's hunks cover in a unified diff.
export const diffLines = (diff: string): DiffLines => {
	const files: DiffLines = new Map();
	let current: { old: Range[]; new: Range[] } | undefined;
	for (const line of diff.split("\n")) {
		const path = /^\+\+\+ b\/(.+)$/.exec(line)?.[1];
		const removed = /^--- a\/(.+)$/.exec(line)?.[1];
		if (line.startsWith("diff --git ")) current = { old: [], new: [] };
		else if (path !== undefined && current !== undefined) {
			files.set(path, current);
		} else if (removed !== undefined && current !== undefined) {
			// A deleted file has no new path; its old one names it.
			files.set(removed, current);
		} else {
			const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
			if (hunk === null || current === undefined) continue;
			const range = (start?: string, count?: string): Range => {
				const first = Number(start);
				const length = count === undefined ? 1 : Number(count);
				return { start: first, end: first + length - 1 };
			};
			current.old.push(range(hunk[1], hunk[2]));
			current.new.push(range(hunk[3], hunk[4]));
		}
	}
	return files;
};

export type PlanFacts = {
	// The lines of the request's diff at its head.
	lines: DiffLines;
	// The review's base, whose old side the request's diff shows.
	base: string;
	// Files whose text in the worktree is not as at the request's head.
	changedSinceHead: ReadonlySet<string>;
	needsPush: boolean;
};

type Placed =
	| { inline: DraftReviewComment }
	| { why: PublishPlan["summary"][number]["why"] };

// Where an annotation goes on the host: inline on lines of the request's
// diff, or in the summary with why not.
export const placeAnnotation = (
	one: Annotation,
	{ lines, base, changedSinceHead }: PlanFacts,
): Placed => {
	const { anchor } = one;
	if (anchor.scope === "change") return { why: "change" };
	if (anchor.scope === "file") return { why: "file" };
	const old = anchor.source !== "worktree";
	if (
		old &&
		(typeof anchor.source === "string" || anchor.source.commit !== base)
	) {
		return { why: "base" };
	}
	if (!old && changedSinceHead.has(anchor.path)) return { why: "changed" };
	const ranges = lines.get(anchor.path)?.[old ? "old" : "new"] ?? [];
	const within = ranges.some(
		({ start, end }) => anchor.startLine >= start && anchor.endLine <= end,
	);
	if (!within) return { why: "notInDiff" };
	const suggestion = one.finding?.suggestion;
	const body = [
		one.title === undefined ? one.text : `**${one.title}**\n\n${one.text}`,
		...(suggestion === undefined || old
			? []
			: [`\`\`\`suggestion\n${suggestion}\n\`\`\``]),
	].join("\n\n");
	return {
		inline: {
			path: anchor.path,
			side: old ? "old" : "new",
			startLine: anchor.startLine,
			endLine: anchor.endLine,
			body,
		},
	};
};

export const publishPlan = (
	annotations: readonly Annotation[],
	facts: PlanFacts,
): PublishPlan => {
	const plan: PublishPlan = {
		inline: [],
		summary: [],
		needsPush: facts.needsPush,
	};
	for (const one of annotations) {
		const placed = placeAnnotation(one, facts);
		if ("inline" in placed) plan.inline.push(one.id);
		else plan.summary.push({ id: one.id, why: placed.why });
	}
	return plan;
};
