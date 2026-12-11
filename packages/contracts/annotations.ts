// Annotations, comments on a change that go back to the agent as review, and
// the findings and questions of a review (docs/spec/06-git-review-pr.md,
// docs/spec/14-review.md): part of the core protocol.
import * as z from "zod";
import { commitHash } from "./worktree-files.ts";

// The text the lines are in: the worktree's files for the new side of a
// change; HEAD, the index or a commit, such as a review's base, for its old
// side.
export const annotationSource = z.union([
	z.enum(["worktree", "head", "index"]),
	z.object({ commit: commitHash }),
]);

// The commented lines and the ones around them, as they were when commented,
// which re-anchoring looks for.
export const annotationSnippet = z.object({
	before: z.array(z.string()),
	lines: z.array(z.string()).min(1),
	after: z.array(z.string()),
});

// Lines are numbered from 1, the last one included.
export const linesAnchor = z.object({
	scope: z.literal("lines"),
	path: z.string().min(1),
	source: annotationSource,
	startLine: z.number().int().positive(),
	endLine: z.number().int().positive(),
	snippet: annotationSnippet,
});

// What an annotation is on: lines, a whole file, or the whole change.
export const annotationAnchor = z.discriminatedUnion("scope", [
	linesAnchor,
	z.object({ scope: z.literal("file"), path: z.string().min(1) }),
	z.object({ scope: z.literal("change") }),
]);

// Who wrote an annotation or a reply: the user, an agent by its provider's
// name, or a reviewer on the source-control host by their login.
export const annotationAuthor = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("you") }),
	z.object({ kind: z.literal("agent"), name: z.string().min(1) }),
	z.object({ kind: z.literal("reviewer"), login: z.string().min(1) }),
]);

export const annotationReply = z.object({
	id: z.string(),
	author: annotationAuthor,
	text: z.string().trim().min(1),
	// Milliseconds since the epoch.
	at: z.number().int(),
});

// An agent-drafted reply or fix for a reviewer's thread, awaiting user
// approval before anything is posted or changed.
export const replyDraft = z.object({
	kind: z.enum(["reply", "fix"]),
	text: z.string().trim().min(1),
	at: z.number().int(),
});

// What an agent's review finding adds (docs/spec/14-review.md).
export const findingAxis = z.enum(["spec", "standards", "correctness"]);
export const findingWeight = z.enum(["must", "could"]);
// Reproducible proof for a finding (e.g. a failing test) or its fix (a passing
// check).
export const findingEvidence = z.object({
	command: z.string().trim().min(1).optional(),
	output: z.string().trim().min(1),
	passed: z.boolean().optional(),
});
export const finding = z.object({
	axis: findingAxis,
	weight: findingWeight,
	// The lines that replace the anchored ones.
	suggestion: z.string().optional(),
	evidence: findingEvidence.optional(),
	// Other agents that independently raised the same finding in a second opinion.
	agreedBy: z.array(z.string().min(1)).optional(),
});

// `sent` went to an agent and waits for it; `dismissed` is a finding the user
// does not take, with the reason the agent reads next time.
export const annotationState = z.enum([
	"open",
	"sent",
	"resolved",
	"dismissed",
]);

// What a view makes an annotation of.
export const annotationDraft = z.object({
	anchor: annotationAnchor,
	text: z.string().trim().min(1),
});

// A `stale` annotation's lines are no longer in its text; its line numbers are
// where they were last.
export const annotation = z.object({
	id: z.string(),
	// Sequential integer per worktree (#1, #2, ...) for human & agent reference.
	number: z.number().int().positive().optional(),
	anchor: annotationAnchor,
	author: annotationAuthor,
	// A finding's one-line title; the text is its body.
	title: z.string().optional(),
	text: z.string().trim().min(1),
	state: annotationState,
	stale: z.boolean(),
	replies: z.array(annotationReply),
	finding: finding.optional(),
	// Why it was dismissed.
	reason: z.string().optional(),
	// Picked to publish to the change request; `suggested` when an agent
	// proposed it and the user has not confirmed it yet.
	pick: z.enum(["no", "suggested", "yes"]),
	// The link to it on the host, once published or when a reviewer wrote it.
	published: z.object({ url: z.string().optional() }).optional(),
	// The host's thread it mirrors, for a reviewer's.
	thread: z.string().optional(),
	// An agent-drafted reply or fix awaiting user approval.
	draft: replyDraft.optional(),
	// An agent's, not yet looked at.
	unread: z.boolean(),
	at: z.number().int(),
});

// What a view may change. Only sending marks an annotation sent.
export const annotationChange = z.object({
	text: annotationDraft.shape.text.optional(),
	state: annotationState.exclude(["sent"]).optional(),
	reason: z.string().optional(),
	pick: z.boolean().optional(),
	read: z.literal(true).optional(),
});

const inWorktree = { worktree: z.string() };
const one = { ...inWorktree, id: z.string() };
const list = z.object({ annotations: z.array(annotation) });
const done = z.object({});

export const annotationRequests = {
	// The worktree's annotations, oldest first, anchored to its texts as they
	// are now.
	"annotations.list": { params: z.object(inWorktree), result: list },
	"annotations.add": {
		params: z.object({ ...inWorktree, draft: annotationDraft }),
		result: z.object({ id: z.string() }),
	},
	"annotations.update": {
		params: z.object({ ...one, change: annotationChange }),
		result: done,
	},
	"annotations.remove": { params: z.object(one), result: done },
	// Sends the open ones by the user to the worktree's review chat, or
	// without a review its active chat, as one message and marks them sent;
	// refused while there is no chat, or the active one's turn runs.
	"annotations.send": { params: z.object(inWorktree), result: done },
};

export const annotationEvents = {
	// After every change, one that re-anchoring made included.
	"annotations.changed": z.object({
		...inWorktree,
		annotations: z.array(annotation),
	}),
};

// What tells two texts apart, as a key.
export const sourceKey = (source: AnnotationSource): string =>
	typeof source === "string" ? source : source.commit;

// The file an annotation is on; undefined for the whole change.
export const annotationPath = ({ anchor }: Annotation): string | undefined =>
	anchor.scope === "change" ? undefined : anchor.path;

// Whether it still asks for something.
export const isOpen = ({ state }: Annotation): boolean =>
	state === "open" || state === "sent";

export const authorName = (author: AnnotationAuthor): string => {
	switch (author.kind) {
		case "you":
			return "You";
		case "agent":
			return author.name;
		case "reviewer":
			return author.login;
	}
};

// Short human-readable reference (#1, #2, ...) falling back to the UUID.
export const annotationRef = (
	one: Pick<Annotation, "id" | "number">,
): string => (one.number === undefined ? one.id : `#${one.number}`);

// Matches either an annotation's exact UUID or its sequential number, as an
// agent may write it: `#1`, `1` or `[#1]`.
export const matchesAnnotationId = (
	one: Pick<Annotation, "id" | "number">,
	query: string,
): boolean => {
	if (one.id === query) return true;
	if (one.number === undefined) return false;
	const match = /^\[?#?(\d+)\]?$/.exec(query.trim());
	return match !== null && Number(match[1]) === one.number;
};

export type AnnotationSource = z.infer<typeof annotationSource>;
export type AnnotationSnippet = z.infer<typeof annotationSnippet>;
export type LinesAnchor = z.infer<typeof linesAnchor>;
export type AnnotationAnchor = z.infer<typeof annotationAnchor>;
export type AnnotationAuthor = z.infer<typeof annotationAuthor>;
export type AnnotationReply = z.infer<typeof annotationReply>;
export type ReplyDraft = z.infer<typeof replyDraft>;
export type FindingAxis = z.infer<typeof findingAxis>;
export type FindingWeight = z.infer<typeof findingWeight>;
export type FindingEvidence = z.infer<typeof findingEvidence>;
export type Finding = z.infer<typeof finding>;
export type AnnotationState = z.infer<typeof annotationState>;
export type AnnotationDraft = z.infer<typeof annotationDraft>;
export type Annotation = z.infer<typeof annotation>;
export type AnnotationChange = z.infer<typeof annotationChange>;
