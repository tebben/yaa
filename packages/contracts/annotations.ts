// Annotations, comments on lines that go back to the agent as review
// (docs/spec/06-git-review-pr.md): part of the core protocol.
import * as z from "zod";

// The text the lines are in: the worktree's files for the new side of a
// change, HEAD or the index for its old side.
export const annotationSource = z.enum(["worktree", "head", "index"]);

// The commented lines and the ones around them, as they were when commented,
// which re-anchoring looks for.
export const annotationSnippet = z.object({
	before: z.array(z.string()),
	lines: z.array(z.string()).min(1),
	after: z.array(z.string()),
});

export const annotationState = z.enum(["open", "sent", "resolved"]);

// What a view makes an annotation of. Lines are numbered from 1, the last one
// included.
export const annotationDraft = z.object({
	path: z.string().min(1),
	source: annotationSource,
	startLine: z.number().int().positive(),
	endLine: z.number().int().positive(),
	snippet: annotationSnippet,
	text: z.string().trim().min(1),
});

// A `stale` annotation's lines are no longer in its text; its line numbers are
// where they were last.
export const annotation = annotationDraft.extend({
	id: z.string(),
	state: annotationState,
	stale: z.boolean(),
});

// What a view may change. Only sending marks an annotation sent.
export const annotationChange = z.object({
	text: annotationDraft.shape.text.optional(),
	state: annotationState.exclude(["sent"]).optional(),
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
		result: done,
	},
	"annotations.update": {
		params: z.object({ ...one, change: annotationChange }),
		result: done,
	},
	"annotations.remove": { params: z.object(one), result: done },
	// Sends the open ones to the worktree's active chat as one message and
	// marks them sent; refused while there is none, no chat, or its turn runs.
	"annotations.send": { params: z.object(inWorktree), result: done },
};

export const annotationEvents = {
	// After every change, one that re-anchoring made included.
	"annotations.changed": z.object({
		...inWorktree,
		annotations: z.array(annotation),
	}),
};

export type AnnotationSource = z.infer<typeof annotationSource>;
export type AnnotationSnippet = z.infer<typeof annotationSnippet>;
export type AnnotationState = z.infer<typeof annotationState>;
export type AnnotationDraft = z.infer<typeof annotationDraft>;
export type Annotation = z.infer<typeof annotation>;
export type AnnotationChange = z.infer<typeof annotationChange>;
