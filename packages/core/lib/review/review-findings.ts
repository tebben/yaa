import { randomUUID } from "node:crypto";
import type {
	Annotation,
	AnnotationAnchor,
	Finding,
} from "@yaa/contracts/annotations";
import type {
	ReadingOrderEntry,
	Review,
	ReviewSummary,
} from "@yaa/contracts/review";
import type { Annotations } from "../annotations/annotations.ts";
import type { ReviewFacts } from "./review-messages.ts";

// What an agent gives for a finding's place: nothing for the whole change, a
// path for a whole file, lines on the new side or the base's.
export type AnchorInput = {
	path?: string | undefined;
	startLine?: number | undefined;
	endLine?: number | undefined;
	side?: "new" | "base" | undefined;
};

export type FindingInput = AnchorInput &
	Finding & { title: string; body: string };

export type FindingUpdate = {
	id: string;
	title?: string | undefined;
	body?: string | undefined;
	weight?: Finding["weight"] | undefined;
	suggestion?: string | undefined;
	evidence?: Finding["evidence"] | undefined;
	state?: "resolved" | "withdrawn" | undefined;
	note?: string | undefined;
};

// The agent of the review's chat or of its second opinion's, by the chat
// whose agent calls a tool.
const callerOf = (review: Review, chat: string) =>
	review.secondOpinion?.chat === chat
		? { second: review.secondOpinion, name: review.secondOpinion.agent }
		: { second: undefined, name: review.agent };

// Whether a second-opinion finding matches an existing finding on the same
// axis and overlapping place, so it can be marked agreed instead of duplicated.
const sameFinding = (
	existing: Annotation,
	axis: Finding["axis"],
	anchor: AnnotationAnchor,
	callerAgent: string,
): boolean => {
	if (
		existing.finding === undefined ||
		existing.finding.axis !== axis ||
		(existing.state !== "open" && existing.state !== "sent") ||
		(existing.author.kind === "agent" && existing.author.name === callerAgent)
	) {
		return false;
	}
	const a = existing.anchor;
	if (a.scope === "change" && anchor.scope === "change") return true;
	if (a.scope === "change" || anchor.scope === "change") return false;
	if (a.path !== anchor.path) return false;
	if (a.scope === "file" || anchor.scope === "file") return true;
	return a.startLine <= anchor.endLine + 2 && anchor.startLine <= a.endLine + 2;
};

type ReviewFindingsOptions = {
	annotations: Annotations;
	// The worktree's review; throws when it has none.
	found(id: string): Review;
	save(review: Review): void;
	// The review's annotation; throws when there is none.
	annotation(id: string, annotationId: string): Annotation;
	anchorFor(
		id: string,
		review: Review,
		input: AnchorInput,
	): Promise<AnnotationAnchor>;
	facts(review: Review): Promise<ReviewFacts>;
	now(): number;
};

// What the review tools do to a review for the agent that calls them: its
// findings, replies, summary and reading order (docs/spec/14-review.md, Tools
// the agent gets). A second opinion's agent agrees with a finding it would
// repeat.
export const createReviewFindings = ({
	annotations,
	found,
	save,
	annotation,
	anchorFor,
	facts,
	now,
}: ReviewFindingsOptions) => ({
	async context(id: string) {
		const review = found(id);
		return { review, facts: await facts(review) };
	},
	async addFinding(id: string, chat: string, input: FindingInput) {
		const review = found(id);
		const anchor = await anchorFor(id, review, input);
		const { second, name: caller } = callerOf(review, chat);
		if (second !== undefined) {
			const match = annotations
				.current(id)
				.find((one) => sameFinding(one, input.axis, anchor, caller));
			if (match !== undefined) {
				const [updated] = await annotations.edit(id, [match.id], (current) => ({
					...current,
					...(current.finding === undefined
						? {}
						: {
								finding: {
									...current.finding,
									agreedBy: [
										...new Set([...(current.finding.agreedBy ?? []), caller]),
									],
								},
							}),
					replies: [
						...current.replies,
						{
							id: randomUUID(),
							author: { kind: "agent", name: caller },
							text: `Agreed: ${input.title}\n\n${input.body}`,
							at: now(),
						},
					],
				}));
				if (updated !== undefined) return updated;
			}
		}
		return annotations.add(
			id,
			{ anchor, text: input.body },
			{
				author: { kind: "agent", name: caller },
				title: input.title,
				finding: {
					axis: input.axis,
					weight: input.weight,
					...(input.suggestion === undefined
						? {}
						: { suggestion: input.suggestion }),
					...(input.evidence === undefined ? {} : { evidence: input.evidence }),
				},
				unread: true,
			},
		);
	},
	async updateFinding(id: string, chat: string, update: FindingUpdate) {
		const review = found(id);
		const one = annotation(id, update.id);
		const own = one.author.kind === "agent" && one.finding !== undefined;
		const edits =
			update.title !== undefined ||
			update.body !== undefined ||
			update.weight !== undefined ||
			update.suggestion !== undefined;
		if (!own && (edits || update.state === "withdrawn")) {
			throw new Error(
				"Only your own findings can be changed or withdrawn; reply in the thread instead",
			);
		}
		if (update.state === "withdrawn") {
			await annotations.remove(id, one.id);
			return;
		}
		await annotations.edit(id, [one.id], (current) => ({
			...current,
			title: update.title ?? current.title,
			text: update.body ?? current.text,
			...(current.finding === undefined
				? {}
				: {
						finding: {
							...current.finding,
							weight: update.weight ?? current.finding.weight,
							...(update.suggestion === undefined
								? {}
								: { suggestion: update.suggestion }),
							...(update.evidence === undefined
								? {}
								: { evidence: update.evidence }),
						},
					}),
			state: update.state === "resolved" ? "resolved" : current.state,
			replies:
				update.note === undefined
					? current.replies
					: [
							...current.replies,
							{
								id: randomUUID(),
								author: {
									kind: "agent",
									name: callerOf(review, chat).name,
								},
								text: update.note,
								at: now(),
							},
						],
		}));
	},
	async reply(id: string, chat: string, annotationId: string, text: string) {
		const review = found(id);
		const one = annotation(id, annotationId);
		await annotations.reply(
			id,
			one.id,
			{ kind: "agent", name: callerOf(review, chat).name },
			text,
		);
	},
	setSummary(id: string, chat: string, summary: ReviewSummary) {
		const review = found(id);
		const { second } = callerOf(review, chat);
		if (second !== undefined) {
			save({ ...review, secondOpinion: { ...second, summary } });
			return;
		}
		save({ ...review, summary });
	},
	setReadingOrder(id: string, files: ReadingOrderEntry[]) {
		save({ ...found(id), readingOrder: files });
	},
	async suggestPublish(id: string, ids: readonly string[]) {
		found(id);
		await annotations.edit(id, ids, (one) => ({
			...one,
			pick: one.pick === "no" ? "suggested" : one.pick,
		}));
	},
	async draftReply(
		id: string,
		annotationId: string,
		kind: "reply" | "fix",
		text: string,
	) {
		found(id);
		const one = annotation(id, annotationId);
		if (one.author.kind !== "reviewer") {
			throw new Error("Only a reviewer's thread can have a drafted reply");
		}
		await annotations.edit(id, [one.id], (current) => ({
			...current,
			draft: { kind, text, at: now() },
		}));
	},
});
